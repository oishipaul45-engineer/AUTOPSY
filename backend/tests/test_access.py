import unittest

from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app
from app.access import ACCESS_KEY


class AccessTests(unittest.TestCase):

    def setUp(self):
        self.client = TestClient(app)

    def test_public_access_status(self):
        response = self.client.get("/api/access/status")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["authorized"])

    def test_invalid_key(self):
        response = self.client.get(
            "/api/access/status",
            headers={"X-Autopsy-Access-Key": "invalid"}
        )
        self.assertFalse(response.json()["authorized"])

    def test_valid_key(self):
        response = self.client.get(
            "/api/access/status",
            headers={"X-Autopsy-Access-Key": ACCESS_KEY}
        )
        self.assertTrue(response.json()["authorized"])

    def test_private_history_blocked(self):
        response = self.client.get("/api/v2/history")
        self.assertEqual(response.status_code, 401)

    def test_private_case_blocked(self):
        response = self.client.get("/api/v2/history/example")
        self.assertEqual(response.status_code, 401)

    def test_private_deletion_blocked(self):
        response = self.client.delete("/api/v2/history/example")
        self.assertEqual(response.status_code, 401)

    def test_private_job_blocked(self):
        response = self.client.get("/api/v2/jobs/example")
        self.assertEqual(response.status_code, 401)

    def test_cloud_engines_blocked(self):
        for path in [
            "/api/v2/jobs",
            "/api/research/run",
            "/api/benchmark/run",
            "/api/arena/compare",
            "/api/repair/run",
            "/api/interaction/run",
            "/api/validation/run",
            "/api/genome/analyze",
            "/api/investigate/run"
        ]:
            with self.subTest(path=path):
                response = self.client.post(path, json={})
                self.assertEqual(response.status_code, 401)

    def test_public_health(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)

    def test_public_offline_diagnostics(self):
        response = self.client.post(
            "/api/offline/diagnose",
            json={
                "prompt": "Use exactly 3 words.",
                "output": "Intelligence requires evidence."
            }
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["external_api_calls"], 0)

    def test_authorized_history_access(self):
        response = self.client.get(
            "/api/v2/history",
            headers={"X-Autopsy-Access-Key": ACCESS_KEY}
        )
        self.assertEqual(response.status_code, 200)


if __name__ == "__main__":
    unittest.main()
