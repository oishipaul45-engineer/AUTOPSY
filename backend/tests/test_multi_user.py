import json
import sqlite3
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

import app.accounts_db as accounts
import app.advanced as advanced
from app.account_quota import consume_experiment, usage_status
from app.account_routes import router as account_router
from app.account_security import create_session, token_digest
from app.security import SecurityMiddleware


class MultiUserTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.account_path, self.history_path = accounts.DATABASE, advanced.DB
        accounts.DATABASE = Path(self.temp.name) / 'accounts.db'
        advanced.DB = Path(self.temp.name) / 'history.db'
        advanced.JOBS.clear()
        with closing(sqlite3.connect(advanced.DB)) as conn, conn:
            conn.execute('CREATE TABLE investigations (id TEXT PRIMARY KEY, created TEXT NOT NULL, payload TEXT NOT NULL)')
            conn.execute('INSERT INTO investigations VALUES (?, ?, ?)', ('legacy', '2020', json.dumps(self.report('legacy'))))
        with accounts.account_db() as conn:
            for user_id in ('alice', 'bob'):
                conn.execute('INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)', (user_id, user_id, user_id + '@example.com', 'unused', 'member', '2020'))
        self.alice, _ = create_session('alice')
        self.bob, _ = create_session('bob')
        self.patchers = [patch('app.security.ACCESS_REQUIRED', True), patch('app.security.ENABLE_CLOUD_EXPERIMENTS', True), patch('app.security.valid_access_key', side_effect=lambda key: key == 'administrator-test-key'), patch('app.security.EXPERIMENTS_PER_MINUTE', 100), patch('app.security.EXPERIMENTS_PER_HOUR', 100)]
        for p in self.patchers: p.start()
        app = FastAPI()
        app.add_middleware(SecurityMiddleware)
        app.include_router(advanced.router)
        app.include_router(account_router)
        @app.post('/api/research/run')
        def cloud(): return {'ok': True}
        @app.post('/api/offline/diagnose')
        def offline(): return {'ok': True}
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        for p in reversed(self.patchers): p.stop()
        accounts.DATABASE, advanced.DB = self.account_path, self.history_path
        advanced.JOBS.clear()
        self.temp.cleanup()

    @staticmethod
    def report(case):
        return {'case_id': case, 'created_at': '2020', 'original_prompt': 'private', 'baseline_score': 1, 'best_score': 2, 'actual_model': 'test', 'completed_model_calls': 1}

    def auth(self, token): return {'Authorization': 'Bearer ' + token}

    def test_migration_ownership_jobs_and_deletion(self):
        advanced.save(self.report('alice-case'), 'alice')
        advanced.save(self.report('bob-case'), 'bob')
        advanced.JOBS['alice-job'] = {'job_id': 'alice-job', 'status': 'running', 'owner_id': 'alice'}
        alice, bob = self.auth(self.alice), self.auth(self.bob)
        self.assertEqual([x['case_id'] for x in self.client.get('/api/v2/history', headers=alice).json()], ['alice-case'])
        for path in ('/api/v2/history/alice-case', '/api/v2/jobs/alice-case', '/api/v2/jobs/alice-job', '/api/v2/history/legacy'):
            self.assertEqual(self.client.get(path, headers=bob).status_code, 404)
        self.assertEqual(self.client.delete('/api/v2/history/alice-case', headers=bob).status_code, 404)
        self.assertEqual(self.client.delete('/api/v2/history/legacy', headers=alice).status_code, 404)
        admin = {'X-Autopsy-Access-Key': 'administrator-test-key'}
        self.assertEqual(self.client.get('/api/v2/history/legacy', headers=admin).status_code, 200)
        self.assertEqual(len(self.client.get('/api/v2/history', headers=admin).json()), 3)
        self.assertEqual(self.client.delete('/api/v2/history/alice-case', headers=alice).status_code, 200)
        self.assertEqual(self.client.get('/api/v2/jobs/alice-case', headers=alice).status_code, 404)
        self.assertEqual(self.client.get('/api/v2/history').status_code, 401)
        self.assertEqual(self.client.delete('/api/v2/history/legacy', headers=admin).status_code, 200)

    def test_job_creation_records_owner(self):
        data = {'prompt': 'Test prompt', 'failed_output': 'failure', 'expected_result': 'expected', 'model': 'gemini', 'repeats': 1}
        with patch.object(advanced.POOL, 'submit') as submit:
            response = self.client.post('/api/v2/jobs', json=data, headers=self.auth(self.alice))
        self.assertEqual(response.status_code, 202)
        job_id = response.json()['job_id']
        self.assertEqual(advanced.JOBS[job_id]['owner_id'], 'alice')
        self.assertEqual(submit.call_args.args[-1], 'alice')
        self.assertEqual(self.client.get('/api/v2/jobs/' + job_id, headers=self.auth(self.bob)).status_code, 404)

    def test_daily_quota_and_administrator(self):
        with patch('app.account_quota.DAILY_LIMIT', 5):
            for _ in range(5):
                self.assertEqual(self.client.post('/api/research/run', headers=self.auth(self.alice)).status_code, 200)
            self.assertEqual(self.client.post('/api/research/run', headers=self.auth(self.alice)).status_code, 429)
            self.assertEqual(self.client.post('/api/research/run', headers=self.auth(self.bob)).status_code, 200)
            self.assertEqual(self.client.post('/api/research/run', headers={'X-Autopsy-Access-Key': 'administrator-test-key'}).status_code, 200)
            profile = self.client.get('/api/accounts/me', headers=self.auth(self.alice)).json()
            self.assertEqual(profile['usage']['used'], 5)
            self.assertEqual(profile['usage']['remaining'], 0)
            self.assertEqual(profile['usage']['reset_timezone'], 'UTC')
            self.assertEqual(self.client.post('/api/offline/diagnose').status_code, 200)
            self.assertEqual(self.client.post('/api/research/run').status_code, 401)

    def test_quota_resets_on_utc_date_change(self):
        with patch('app.account_quota.DAILY_LIMIT', 1):
            with patch('app.account_quota.today', return_value='2026-12-01'):
                self.assertTrue(consume_experiment('alice'))
                self.assertFalse(consume_experiment('alice'))
            with patch('app.account_quota.today', return_value='2026-12-02'):
                self.assertEqual(usage_status('alice')['remaining'], 1)
                self.assertTrue(consume_experiment('alice'))

    def test_concurrent_quota_is_atomic(self):
        with patch('app.account_quota.DAILY_LIMIT', 5):
            with ThreadPoolExecutor(max_workers=10) as pool:
                results = list(pool.map(lambda _: consume_experiment('alice'), range(20)))
            self.assertEqual(sum(results), 5)
            self.assertEqual(usage_status('alice')['remaining'], 0)

    def test_expiry_and_logout(self):
        self.assertEqual(self.client.get('/api/accounts/me', headers=self.auth(self.alice)).status_code, 200)
        self.assertEqual(self.client.post('/api/accounts/logout', headers=self.auth(self.alice)).status_code, 200)
        self.assertEqual(self.client.get('/api/accounts/me', headers=self.auth(self.alice)).status_code, 401)
        self.assertEqual(self.client.get('/api/v2/history', headers=self.auth(self.alice)).status_code, 401)
        with accounts.account_db() as conn:
            conn.execute('UPDATE sessions SET expires_at=? WHERE token_hash=?', (int(time.time()) - 1, token_digest(self.bob)))
        self.assertEqual(self.client.get('/api/accounts/me', headers=self.auth(self.bob)).status_code, 401)
        self.assertEqual(self.client.get('/api/v2/history', headers=self.auth(self.bob)).status_code, 401)

    def test_authentication_rate_limit(self):
        with patch('app.security.AUTH_REQUESTS_PER_MINUTE', 2):
            app = FastAPI()
            app.add_middleware(SecurityMiddleware)
            app.include_router(account_router)
            with TestClient(app) as client:
                self.assertEqual(client.post('/api/accounts/login', json={'email': 'x@example.com', 'password': 'bad'}).status_code, 401)
                self.assertEqual(client.post('/api/accounts/login', json={'email': 'x@example.com', 'password': 'bad'}).status_code, 401)
                self.assertEqual(client.post('/api/accounts/login', json={'email': 'x@example.com', 'password': 'bad'}).status_code, 429)
                self.assertEqual(client.get('/health').status_code, 404)
