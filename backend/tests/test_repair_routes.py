import unittest

from unittest.mock import patch

from app.main import app

from app.access import requires_access
from app.security import LOCAL_POST_PATHS

from app.repair_routes import (
    AdvancedRepairRequest,
    advanced_repair
)


def request(**kwargs):

    payload = {
        "prompt": "Return only valid JSON.",
        "expected_result": "Return only valid JSON.",
        "original_output": (
            '```json\n{"status":"online"}\n```'
        ),
        "evaluate_quality": False
    }

    payload.update(kwargs)

    return AdvancedRepairRequest(**payload)


class AdvancedRepairRouteTests(unittest.TestCase):

    def test_route_registered(self):

        self.assertIn(
            "/api/repair/advanced",
            app.openapi()["paths"]
        )

    def test_route_not_public(self):

        self.assertTrue(
            requires_access(
                "POST",
                "/api/repair/advanced"
            )
        )

        self.assertNotIn(
            "/api/repair/advanced",
            LOCAL_POST_PATHS
        )

    def test_adaptive_local(self):

        report = advanced_repair(
            request(mode="adaptive")
        )

        self.assertEqual(
            report["status"],
            "verified_repair"
        )

        self.assertEqual(
            report["repair_source"],
            "local"
        )

    def test_guarded_local(self):

        report = advanced_repair(
            request(mode="guarded")
        )

        self.assertTrue(
            report["guard"]["accepted_repair"]
        )

        self.assertEqual(
            report["guard"]["metrics"][
                "observed_total_tokens"
            ],
            0
        )

