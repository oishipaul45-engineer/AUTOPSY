import os
import hashlib
import base64
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse
from fastapi.testclient import TestClient
from fastapi import FastAPI
from app.account_routes import router as accounts_router
from app.github_auth import router as github_router
from app.security import SecurityMiddleware
import app.accounts_db as db

class Response:
    def __init__(self, data): self.data = data
    def raise_for_status(self): pass
    def json(self): return self.data

class GithubClient:
    def __init__(self, **kwargs): pass
    async def __aenter__(self): return self
    async def __aexit__(self, *args): pass
    async def post(self, url, **kwargs):
        GithubClient.verifier = kwargs['data']['code_verifier']
        assert GithubClient.verifier
        return Response({'access_token': 'test-token'})
    async def get(self, url, **kwargs):
        if url.endswith('/emails'): return Response([{'email': 'github@example.com', 'primary': True, 'verified': True}])
        return Response({'id': 123, 'login': 'researcher'})

class GithubOAuthTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.original_db = db.DATABASE
        db.DATABASE = Path(self.directory.name) / 'accounts.db'
        self.env = patch.dict(os.environ, {'GITHUB_CLIENT_ID': 'test', 'GITHUB_CLIENT_SECRET': 'test', 'GITHUB_CALLBACK_URL': 'http://testserver/api/accounts/github/callback', 'AUTOPSY_FRONTEND_URL': 'http://localhost:5173', 'AUTOPSY_GITHUB_LOGIN': 'true'})
        self.env.start()
        test_app = FastAPI()
        test_app.add_middleware(SecurityMiddleware)
        test_app.include_router(accounts_router)
        test_app.include_router(github_router)
        self.client = TestClient(test_app)
    def tearDown(self):
        self.client.close(); self.env.stop(); db.DATABASE = self.original_db; self.directory.cleanup()
    def start(self):
        response = self.client.get('/api/accounts/github/start', params={'binding': hashlib.sha256(b'x' * 64).hexdigest()}, follow_redirects=False)
        self.assertEqual(response.status_code, 302)
        query = parse_qs(urlparse(response.headers['location']).query)
        self.assertEqual(query['code_challenge_method'], ['S256'])
        self.assertNotIn('repo', query['scope'][0])
        self.challenge = query['code_challenge'][0]
        return query['state'][0]
    def test_state_ticket_and_session(self):
        state = self.start()
        self.assertEqual(self.client.get('/api/accounts/github/callback', params={'state': 'wrong', 'code': 'code'}).status_code, 400)
        with patch('app.github_auth.httpx.AsyncClient', GithubClient):
            response = self.client.get('/api/accounts/github/callback', params={'state': state, 'code': 'code'}, follow_redirects=False)
        self.assertEqual(response.status_code, 303)
        expected = base64.urlsafe_b64encode(hashlib.sha256(GithubClient.verifier.encode()).digest()).rstrip(b'=').decode()
        self.assertEqual(self.challenge, expected)
        self.assertEqual(urlparse(response.headers['location']).netloc, 'localhost:5173')
        ticket = parse_qs(urlparse(response.headers['location']).fragment)['github_ticket'][0]
        self.assertEqual(self.client.get('/api/accounts/github/callback', params={'state': state, 'code': 'code'}).status_code, 400)
        self.client.cookies.clear()  # Exchange works across localhost / 127.0.0.1 without third-party cookies.
        response = self.client.post('/api/accounts/github/exchange', json={'ticket': ticket, 'verifier': 'x' * 64})
        self.assertEqual(response.status_code, 200)
        token = response.json()['access_token']
        self.assertEqual(self.client.get('/api/accounts/me', headers={'Authorization': 'Bearer ' + token}).json()['user']['role'], 'member')
        self.assertEqual(self.client.post('/api/accounts/github/exchange', json={'ticket': ticket, 'verifier': 'x' * 64}).status_code, 400)
    def test_email_collision_does_not_link(self):
        self.client.post('/api/accounts/signup', json={'name': 'Existing', 'email': 'github@example.com', 'password': 'test-password-123'})
        state = self.start()
        with patch('app.github_auth.httpx.AsyncClient', GithubClient):
            response = self.client.get('/api/accounts/github/callback', params={'state': state, 'code': 'code'}, follow_redirects=False)
        self.assertIn('github_error=failed', response.headers['location'])
        with db.account_db() as conn:
            self.assertEqual(conn.execute('SELECT count(*) FROM github_identities').fetchone()[0], 0)

    def test_state_rejects_wrong_browser_and_expiration(self):
        state = self.start()
        with TestClient(self.client.app) as other:
            response = other.get('/api/accounts/github/callback', params={'state': state, 'code': 'code'})
            self.assertEqual(response.status_code, 400)
        with db.account_db() as conn:
            conn.execute('UPDATE github_flows SET expires = 0')
        response = self.client.get('/api/accounts/github/callback', params={'state': state, 'code': 'code'})
        self.assertEqual(response.status_code, 400)

    def test_ticket_rejects_wrong_verifier_and_expiration(self):
        state = self.start()
        with patch('app.github_auth.httpx.AsyncClient', GithubClient):
            response = self.client.get('/api/accounts/github/callback', params={'state': state, 'code': 'code'}, follow_redirects=False)
        ticket = parse_qs(urlparse(response.headers['location']).fragment)['github_ticket'][0]
        self.assertEqual(self.client.post('/api/accounts/github/exchange', json={'ticket': ticket, 'verifier': 'z' * 64}).status_code, 400)
        with db.account_db() as conn:
            conn.execute('UPDATE github_tickets SET expires = 0')
        self.assertEqual(self.client.post('/api/accounts/github/exchange', json={'ticket': ticket, 'verifier': 'x' * 64}).status_code, 400)

    def test_unbound_legacy_start_returns_to_frontend_and_rejects_bad_binding(self):
        response = self.client.get('/api/accounts/github/start', follow_redirects=False)
        self.assertEqual(response.status_code, 303)
        self.assertEqual(response.headers['location'], 'http://localhost:5173/?github_start=1')
        self.assertEqual(self.client.get('/api/accounts/github/start', params={'binding': 'invalid'}).status_code, 400)
        with db.account_db() as conn:
            self.assertFalse(conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='github_flows'").fetchone())

    def test_config_and_oauth_cookie_policy(self):
        response = self.client.get('/api/accounts/github/config')
        self.assertEqual(response.json(), {'frontend_url': 'http://localhost:5173'})
        response = self.client.get('/api/accounts/github/start', params={'binding': hashlib.sha256(b'x' * 64).hexdigest()}, follow_redirects=False)
        cookie = response.headers['set-cookie'].lower()
        self.assertIn('httponly', cookie)
        self.assertIn('samesite=lax', cookie)
        self.assertIn('path=/api/accounts/github', cookie)

    def test_cors_supports_frontend_ticket_exchange(self):
        from app.main import app
        with TestClient(app) as client:
            response = client.options('/api/accounts/github/exchange', headers={
                'Origin': 'http://localhost:5173',
                'Access-Control-Request-Method': 'POST',
                'Access-Control-Request-Headers': 'content-type',
            })
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.headers['access-control-allow-origin'], 'http://localhost:5173')
            self.assertEqual(response.headers['access-control-allow-credentials'], 'true')

    def test_production_cookie_requires_https(self):
        with patch('app.github_auth.PRODUCTION', True):
            response = self.client.get('/api/accounts/github/start', params={'binding': hashlib.sha256(b'x' * 64).hexdigest()}, follow_redirects=False)
        self.assertIn('secure', response.headers['set-cookie'].lower())

    def test_email_signup_login_and_logout_still_work(self):
        signup = self.client.post('/api/accounts/signup', json={'name': 'Test User', 'email': 'person@example.com', 'password': 'a-strong-test-password'})
        self.assertEqual(signup.status_code, 201)
        token = signup.json()['access_token']
        self.assertEqual(self.client.post('/api/accounts/logout', headers={'Authorization': 'Bearer ' + token}).status_code, 200)
        self.assertEqual(self.client.get('/api/accounts/me', headers={'Authorization': 'Bearer ' + token}).status_code, 401)
        login = self.client.post('/api/accounts/login', json={'email': 'person@example.com', 'password': 'a-strong-test-password'})
        self.assertEqual(login.status_code, 200)
        self.assertEqual(self.client.get('/api/accounts/me', headers={'Authorization': 'Bearer ' + login.json()['access_token']}).status_code, 200)
