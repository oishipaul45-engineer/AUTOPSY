import base64
import hashlib
import os
import secrets
import time
from datetime import datetime, timezone
from urllib.parse import urlencode
from uuid import uuid4

import httpx
from fastapi import APIRouter, Cookie, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from app.accounts_db import account_db
from app.account_security import create_session, token_digest
from app.security_config import PRODUCTION

router = APIRouter(prefix='/api/accounts/github')
COOKIE = 'autopsy_github_flow'
TTL = 300


def settings():
    values = [os.getenv(k, '').strip() for k in ('GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'GITHUB_CALLBACK_URL', 'AUTOPSY_FRONTEND_URL')]
    if not all(values) or os.getenv('AUTOPSY_GITHUB_LOGIN', 'false').lower() not in ('true', '1', 'yes'):
        raise HTTPException(503, 'GitHub sign-in is unavailable.')
    return values


def init(conn):
    conn.execute('CREATE TABLE IF NOT EXISTS github_identities (github_id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id))')
    conn.execute('CREATE TABLE IF NOT EXISTS github_flows (state_hash TEXT PRIMARY KEY, browser_hash TEXT NOT NULL, verifier TEXT NOT NULL, expires INTEGER NOT NULL, binding TEXT NOT NULL)')
    if 'binding' not in {row['name'] for row in conn.execute('PRAGMA table_info(github_flows)')}:
        conn.execute("ALTER TABLE github_flows ADD COLUMN binding TEXT NOT NULL DEFAULT ''")
    conn.execute('CREATE TABLE IF NOT EXISTS github_tickets (ticket_hash TEXT PRIMARY KEY, browser_hash TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL)')
    now = int(time.time())
    conn.execute('DELETE FROM github_flows WHERE expires <= ?', (now,))
    conn.execute('DELETE FROM github_tickets WHERE expires <= ?', (now,))
    conn.commit()


@router.get('/config')
def github_config():
    _, _, _, frontend = settings()
    return {'frontend_url': frontend.rstrip('/')}


@router.get('/start')
def start(binding: str = ''):
    # Old links may reach the endpoint directly; the frontend must first
    # create the per-tab verifier before any authorization flow is started.
    if not binding:
        _, _, _, frontend = settings()
        return RedirectResponse(frontend.rstrip('/') + '/?github_start=1', status_code=303)
    if len(binding) != 64 or any(c not in '0123456789abcdef' for c in binding):
        raise HTTPException(400, 'Invalid browser binding.')
    client, _, callback, _ = settings()
    state, browser, verifier = (secrets.token_urlsafe(32), secrets.token_urlsafe(32), secrets.token_urlsafe(64))
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    with account_db() as conn:
        init(conn)
        conn.execute('INSERT INTO github_flows (state_hash, browser_hash, verifier, expires, binding) VALUES (?, ?, ?, ?, ?)', (token_digest(state), token_digest(browser), verifier, int(time.time()) + TTL, binding))
    url = 'https://github.com/login/oauth/authorize?' + urlencode({'client_id': client, 'redirect_uri': callback, 'scope': 'read:user user:email', 'state': state, 'code_challenge': challenge, 'code_challenge_method': 'S256'})
    response = RedirectResponse(url, status_code=302)
    response.set_cookie(COOKIE, browser, max_age=TTL, httponly=True, secure=PRODUCTION, samesite='lax', path='/api/accounts/github')
    return response


@router.get('/callback')
async def callback(request: Request, state: str = '', code: str = '', flow: str = Cookie(default='', alias=COOKIE)):
    client, secret, callback_url, frontend = settings()
    if not state or not flow or len(state) > 256 or len(flow) > 256:
        raise HTTPException(400, 'Invalid or expired GitHub login.')
    with account_db() as conn:
        init(conn)
        conn.execute('BEGIN IMMEDIATE')
        row = conn.execute('SELECT verifier, browser_hash, binding FROM github_flows WHERE state_hash = ? AND expires > ?', (token_digest(state), int(time.time()))).fetchone()
        if not row or not secrets.compare_digest(row['browser_hash'], token_digest(flow)):
            raise HTTPException(400, 'Invalid or expired GitHub login.')
        conn.execute('DELETE FROM github_flows WHERE state_hash = ?', (token_digest(state),))
        verifier = row['verifier']
        binding = row['binding']
    if not code or len(code) > 2048 or request.query_params.get('error'):
        return RedirectResponse(frontend.rstrip('/') + '/?github_error=cancelled', status_code=303)
    try:
        async with httpx.AsyncClient(timeout=10) as http:
            token_response = await http.post('https://github.com/login/oauth/access_token', data={'client_id': client, 'client_secret': secret, 'code': code, 'redirect_uri': callback_url, 'code_verifier': verifier}, headers={'Accept': 'application/json'})
            token_response.raise_for_status()
            token = token_response.json().get('access_token')
            if not token:
                raise ValueError('Missing token')
            headers = {'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}
            user_response = await http.get('https://api.github.com/user', headers=headers)
            emails_response = await http.get('https://api.github.com/user/emails', headers=headers)
            user_response.raise_for_status()
            emails_response.raise_for_status()
            identity, emails = user_response.json(), emails_response.json()
        github_id = str(identity['id'])
        email = next((e['email'].strip().lower() for e in emails if e.get('primary') and e.get('verified') and e.get('email')), None)
        if not email:
            raise ValueError('No verified email')
        name = (identity.get('name') or identity.get('login') or 'GitHub user').strip()[:100]
        with account_db() as conn:
            init(conn)
            conn.execute('BEGIN IMMEDIATE')
            linked = conn.execute('SELECT u.id, u.active FROM github_identities g JOIN users u ON u.id = g.user_id WHERE g.github_id = ?', (github_id,)).fetchone()
            if linked:
                if not linked['active']:
                    raise ValueError('Inactive account')
                user_id = linked['id']
            else:
                if conn.execute('SELECT 1 FROM users WHERE email = ?', (email,)).fetchone():
                    raise ValueError('Account exists')
                user_id = str(uuid4())
                conn.execute('INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)', (user_id, name, email, 'github-only', 'member', datetime.now(timezone.utc).isoformat()))
                conn.execute('INSERT INTO github_identities VALUES (?, ?)', (github_id, user_id))
            ticket = secrets.token_urlsafe(32)
            conn.execute('INSERT INTO github_tickets VALUES (?, ?, ?, ?)', (token_digest(ticket), binding, user_id, int(time.time()) + TTL))
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return RedirectResponse(frontend.rstrip('/') + '/?github_error=failed', status_code=303)
    return RedirectResponse(frontend.rstrip('/') + '/#github_ticket=' + ticket, status_code=303)


class TicketRequest(BaseModel):
    ticket: str = Field(min_length=1, max_length=256)
    verifier: str = Field(min_length=32, max_length=256)


@router.post('/exchange')
def exchange(body: TicketRequest):
    with account_db() as conn:
        init(conn)
        conn.execute('BEGIN IMMEDIATE')
        row = conn.execute('SELECT t.user_id, t.browser_hash FROM github_tickets t JOIN users u ON u.id = t.user_id WHERE t.ticket_hash = ? AND t.expires > ? AND u.active = 1', (token_digest(body.ticket), int(time.time()))).fetchone()
        if not row or not secrets.compare_digest(row['browser_hash'], token_digest(body.verifier)):
            raise HTTPException(400, 'Invalid or expired login ticket.')
        conn.execute('DELETE FROM github_tickets WHERE ticket_hash = ?', (token_digest(body.ticket),))
        user_id = row['user_id']
    token, expires = create_session(user_id)
    return {'access_token': token, 'token_type': 'bearer', 'expires_at': expires}
