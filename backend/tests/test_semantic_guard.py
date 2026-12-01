import unittest

from unittest.mock import patch

from app.repair import RepairRequest

from app.semantic_guard import (
    decide_recommendation,
    run_guarded_repair
)


class SemanticGuardTests(unittest.TestCase):

    def decision(self, *args, **kwargs):

        return decide_recommendation(
            *args, **kwargs
        )["decision"]

    def test_mechanical_failure(self):

        self.assertEqual(
            self.decision(False, "low", "preserved"),
            "reject"
        )

    def test_material_regression(self):

        self.assertEqual(
            self.decision(True, "low", "material_regression"),
            "reject"
        )

    def test_preserved_response(self):

        self.assertEqual(
            self.decision(True, "low", "preserved"),
            "recommend"
        )

    def test_minor_drift(self):

        self.assertEqual(
            self.decision(True, "low", "minor_drift"),
            "recommend_with_warning"
        )

    def test_uncertain_verdict(self):

        self.assertEqual(
            self.decision(True, "low", "uncertain"),
            "review"
        )

    def test_missing_contextual_evaluation(self):

        self.assertEqual(
            self.decision(True, "low"),
            "review"
        )

    def test_high_risk_overrides_recommendation(self):

        self.assertEqual(
            self.decision(True, "high", "preserved"),
            "review"
        )

    def test_review_warning_preserved(self):

        self.assertEqual(
            self.decision(True, "review", "preserved"),
            "recommend_with_warning"
        )

    def test_trusted_local_transform(self):

        self.assertEqual(
            self.decision(
                True,
                "low",
                trusted_local_transform=True
            ),
            "recommend_local"
        )

