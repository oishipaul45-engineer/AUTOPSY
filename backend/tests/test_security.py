from app.access import ACCESS_KEY
import unittest

from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.security import (
    SlidingWindow,
    SecurityMiddleware
)


class SecurityTests(unittest.TestCase):

    def make_client(self):

        app = FastAPI()

        app.add_middleware(SecurityMiddleware)

        @app.get("/health")
        def health():
            return {"status": "healthy"}

        @app.post("/api/offline/diagnose")
        def offline(data: dict):
            return data

        @app.post("/api/research/run")
        def research(data: dict):
            return {"status": "accepted"}

        return TestClient(
            app,
            headers={
                "X-Autopsy-Access-Key": ACCESS_KEY
            }
        )

    def test_rate_limit(self):

        limiter = SlidingWindow(2, 60)

        self.assertTrue(limiter.allow("client"))
        self.assertTrue(limiter.allow("client"))
        self.assertFalse(limiter.allow("client"))

    def test_independent_clients(self):

        limiter = SlidingWindow(1, 60)

        self.assertTrue(limiter.allow("first"))
        self.assertFalse(limiter.allow("first"))
        self.assertTrue(limiter.allow("second"))

    def test_rate_limit_expiration(self):

        limiter = SlidingWindow(1, 60)

        with patch(
            "app.security.time.monotonic",
            return_value=100
        ):

            self.assertTrue(limiter.allow("client"))

        with patch(
            "app.security.time.monotonic",
            return_value=161
        ):

            self.assertTrue(limiter.allow("client"))

    def test_security_headers(self):

        with self.make_client() as client:

            response = client.get("/health")

            self.assertEqual(response.status_code, 200)

            self.assertEqual(
                response.headers["x-content-type-options"],
                "nosniff"
            )

            self.assertEqual(
                response.headers["x-frame-options"],
                "DENY"
            )

    def test_oversized_request(self):

        with patch(
            "app.security.MAX_REQUEST_BYTES",
            100
        ):

            with self.make_client() as client:

                response = client.post(
                    "/api/offline/diagnose",
                    json={"prompt": "x" * 200}
                )

                self.assertEqual(
                    response.status_code, 413
                )

    def test_normal_request(self):

        with self.make_client() as client:

            response = client.post(
                "/api/offline/diagnose",
                json={"prompt": "Test"}
            )

            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["prompt"], "Test")

    def test_cloud_access_disabled(self):

        with patch(
            "app.security.ENABLE_CLOUD_EXPERIMENTS",
            False
        ):

            with self.make_client() as client:

                response = client.post(
                    "/api/research/run",
                    json={}
                )

                self.assertEqual(
                    response.status_code, 403
                )

    def test_offline_remains_available(self):

        with patch(
            "app.security.ENABLE_CLOUD_EXPERIMENTS",
            False
        ):

            with self.make_client() as client:

                response = client.post(
                    "/api/offline/diagnose",
                    json={}
                )

                self.assertEqual(
                    response.status_code, 200
                )

    def test_general_request_limit(self):

        with patch(
            "app.security.REQUESTS_PER_MINUTE",
            2
        ):

            with self.make_client() as client:

                self.assertEqual(
                    client.get("/health").status_code,
                    200
                )

                self.assertEqual(
                    client.get("/health").status_code,
                    200
                )

                self.assertEqual(
                    client.get("/health").status_code,
                    429
                )

    def test_experiment_limit(self):

        with patch(
            "app.security.EXPERIMENTS_PER_MINUTE",
            1
        ), patch(
            "app.security.ENABLE_CLOUD_EXPERIMENTS",
            True
        ):

            with self.make_client() as client:

                first = client.post(
                    "/api/research/run", json={}
                )

                second = client.post(
                    "/api/research/run", json={}
                )

                self.assertEqual(first.status_code, 200)
                self.assertEqual(second.status_code, 429)


if __name__ == "__main__":
    unittest.main()
