import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
import app.accounts_db as accounts
import app.afa as afa
from app.account_security import create_session
from app.account_quota import usage_status
from app.security import SecurityMiddleware

class FakeModels:
    def __init__(self): self.calls = 0
    def generate_content(self, **kwargs):
        self.calls += 1
        return SimpleNamespace(text='one two three', candidates=[], usage_metadata=SimpleNamespace(prompt_token_count=10, candidates_token_count=3, total_token_count=13))
class FakeClient:
    def __init__(self): self.models = FakeModels()
    def close(self): pass

class AFATests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.previous = accounts.DATABASE
        accounts.DATABASE = Path(self.temp.name) / 'accounts.db'
        with accounts.account_db() as conn:
            for name in ('alice', 'bob'):
                conn.execute('INSERT INTO users (id,name,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)', (name, name, name+'@example.test', 'unused', 'member', '2020'))
        self.alice = create_session('alice')[0]
        self.bob = create_session('bob')[0]
        self.patches = [patch('app.security.ACCESS_REQUIRED', True), patch('app.security.ENABLE_CLOUD_EXPERIMENTS', True), patch('app.security.EXPERIMENTS_PER_MINUTE', 100), patch('app.security.EXPERIMENTS_PER_HOUR', 100), patch('app.afa.run_local_prediction', return_value={'status':'unavailable','message':'No local model'})]
        for item in self.patches: item.start()
        app = FastAPI(); app.add_middleware(SecurityMiddleware); app.include_router(afa.router)
        self.client = TestClient(app)
        self.input = {'prompt':'Respond with exactly 3 words.', 'failed_output':'one', 'expected_result':'Return three words.'}
    def tearDown(self):
        self.client.close()
        for item in reversed(self.patches): item.stop()
        accounts.DATABASE = self.previous
        self.temp.cleanup()
    def headers(self, token): return {'Authorization':'Bearer '+token}
    def make_plan(self):
        response = self.client.post('/api/afa/plans', json=self.input, headers=self.headers(self.alice))
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()['plan_id']
    def test_public_local_plan_and_missing_model(self):
        with patch('app.afa.get_client') as cloud:
            response = self.client.post('/api/offline/afa', json=self.input)
        self.assertEqual(response.status_code, 200)
        report = response.json()
        self.assertEqual(report['status'], 'cloud_recommended')
        self.assertTrue(report['cloud_eligible'])
        self.assertEqual(report['budget']['calls_attempted'], 0)
        self.assertIsNone(report['uncertainty'])
        self.assertEqual(report['afpm']['status'], 'unavailable')
        self.assertEqual(len(report['unresolved_failures']), 1)
        cloud.assert_not_called()
    def test_conflict_stops_repair_and_cloud(self):
        data = {'prompt':'Return at least 8 words.', 'failed_output':'one', 'expected_result':'Use at most 3 words.'}
        with patch('app.afa.try_local_repair') as local, patch('app.afa.get_client') as cloud:
            report = self.client.post('/api/offline/afa', json=data).json()
            plan = self.client.post('/api/afa/plans', json=data, headers=self.headers(self.alice))
        self.assertEqual(report['status'], 'conflicting_constraints')
        self.assertTrue(report['conflicts']); self.assertFalse(report['cloud_eligible'])
        self.assertEqual(plan.status_code, 409)
        local.assert_not_called(); cloud.assert_not_called()
    def test_verified_local_json_repair(self):
        data = {'prompt':'Return valid JSON.', 'failed_output':'```json\n{"ok": true}\n```', 'expected_result':'Return valid JSON.'}
        with patch('app.afa.get_client') as cloud:
            report = self.client.post('/api/offline/afa', json=data).json()
        self.assertEqual(report['status'], 'verified_local_repair')
        self.assertEqual(report['local_repair']['output'], '{"ok": true}')
        self.assertFalse(report['cloud_eligible']); self.assertTrue(report['verified_findings'])
        cloud.assert_not_called()
    def test_account_ownership_approval_budget_and_replay(self):
        self.assertEqual(self.client.post('/api/afa/plans', json=self.input).status_code, 401)
        plan = self.make_plan(); path = '/api/afa/plans/' + plan
        self.assertEqual(self.client.get(path, headers=self.headers(self.bob)).status_code, 404)
        self.assertEqual(self.client.post(path+'/execute', json={'approved':True}, headers=self.headers(self.bob)).status_code, 404)
        self.assertEqual(self.client.post(path+'/execute', json={'approved':False}, headers=self.headers(self.alice)).status_code, 400)
        self.assertEqual(self.client.post(path+'/execute', json={'approved':True, 'budget':100}, headers=self.headers(self.alice)).status_code, 422)
        self.assertEqual(usage_status('alice')['used'], 0)
        client = FakeClient()
        with patch('app.afa.get_client', return_value=client) as get_client:
            response = self.client.post(path+'/execute', json={'approved':True}, headers=self.headers(self.alice))
            self.assertEqual(response.status_code, 200, response.text)
            report = response.json()
            self.assertEqual(report['status'], 'verified_cloud_repair')
            self.assertEqual(report['budget']['calls_attempted'], 1)
            self.assertEqual(report['budget']['total_tokens'], 13)
            self.assertTrue(report['cloud_result']['verified_mechanically'])
            self.assertEqual(self.client.post(path+'/execute', json={'approved':True}, headers=self.headers(self.alice)).status_code, 409)
        get_client.assert_called_once_with(single_attempt=True)
        self.assertEqual(client.models.calls, 1)
        self.assertEqual(usage_status('alice')['used'], 1); self.assertEqual(usage_status('bob')['used'], 0)
        self.assertEqual(self.client.get(path, headers=self.headers(self.alice)).json()['plan_status'], 'completed')
    def test_quota_exhaustion_never_calls_provider(self):
        plan = self.make_plan(); path = '/api/afa/plans/'+plan
        with patch('app.afa.consume_experiment', return_value=False), patch('app.afa.get_client') as cloud:
            response = self.client.post(path+'/execute', json={'approved':True}, headers=self.headers(self.alice))
        self.assertEqual(response.status_code, 429)
        self.assertEqual(self.client.get(path, headers=self.headers(self.alice)).json()['plan_status'], 'awaiting_approval')
        cloud.assert_not_called()
    def test_failed_provider_does_not_claim_success(self):
        plan = self.make_plan(); client = FakeClient()
        client.models.generate_content = lambda **kwargs: (_ for _ in ()).throw(RuntimeError('provider unavailable'))
        with patch('app.afa.get_client', return_value=client):
            report = self.client.post('/api/afa/plans/'+plan+'/execute', json={'approved':True}, headers=self.headers(self.alice)).json()
        self.assertEqual(report['status'], 'cloud_failed'); self.assertEqual(report['budget']['calls_attempted'], 1)
        self.assertIsNone(report['budget']['total_tokens']); self.assertNotIn('candidate', report['cloud_result'])

    def test_concurrent_execution_is_claimed_once(self):
        plan = self.make_plan(); path = '/api/afa/plans/' + plan
        entered, release = threading.Event(), threading.Event()
        client = FakeClient()
        original = client.models.generate_content
        def blocked(**kwargs):
            entered.set()
            if not release.wait(5): raise RuntimeError('test timeout')
            return original(**kwargs)
        client.models.generate_content = blocked
        with patch('app.afa.get_client', return_value=client):
            with ThreadPoolExecutor(max_workers=2) as pool:
                first = pool.submit(self.client.post, path+'/execute', json={'approved':True}, headers=self.headers(self.alice))
                self.assertTrue(entered.wait(5))
                running = self.client.get(path, headers=self.headers(self.alice)).json()
                self.assertEqual(running['plan_status'], 'running')
                self.assertIsNone(running['budget']['calls_attempted'])
                second = self.client.post(path+'/execute', json={'approved':True}, headers=self.headers(self.alice))
                release.set()
                self.assertEqual(first.result().status_code, 200)
        self.assertEqual(second.status_code, 409)
        self.assertEqual(client.models.calls, 1)
        self.assertEqual(usage_status('alice')['used'], 1)

    def test_real_daily_quota_prevents_cloud_call(self):
        plan = self.make_plan()
        with patch('app.account_quota.DAILY_LIMIT', 1):
            from app.account_quota import consume_experiment
            self.assertTrue(consume_experiment('alice'))
            with patch('app.afa.get_client') as cloud:
                response = self.client.post('/api/afa/plans/'+plan+'/execute', json={'approved':True}, headers=self.headers(self.alice))
            self.assertEqual(response.status_code, 429)
            self.assertEqual(usage_status('alice')['used'], 1)
            cloud.assert_not_called()

    def test_phrase_contradiction_is_rejected(self):
        data = {'prompt':'You must include "apple".', 'failed_output':'apple', 'expected_result':'Do not include "apple".'}
        report = self.client.post('/api/offline/afa', json=data).json()
        self.assertEqual(report['status'], 'conflicting_constraints')
        self.assertFalse(report['cloud_eligible'])

    def test_global_limit_still_applies_to_approved_cloud_calls(self):
        with patch('app.security.EXPERIMENTS_PER_HOUR', 1):
            app = FastAPI(); app.add_middleware(SecurityMiddleware); app.include_router(afa.router)
            with TestClient(app) as client, patch('app.afa.get_client', side_effect=lambda **kwargs: FakeClient()) as cloud:
                first = client.post('/api/afa/plans', json=self.input, headers=self.headers(self.alice)).json()['plan_id']
                second = client.post('/api/afa/plans', json=self.input, headers=self.headers(self.alice)).json()['plan_id']
                self.assertEqual(client.post('/api/afa/plans/'+first+'/execute', json={'approved':True}, headers=self.headers(self.alice)).status_code, 200)
                self.assertEqual(client.post('/api/afa/plans/'+second+'/execute', json={'approved':True}, headers=self.headers(self.alice)).status_code, 429)
                self.assertEqual(client.post('/api/offline/afa', json=self.input).status_code, 200)
                self.assertEqual(cloud.call_count, 1)
