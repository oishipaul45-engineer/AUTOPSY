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

    def test_local_json_zero_cloud_calls(self):

        request = RepairRequest(
            prompt="Return only valid JSON.",
            expected_result="Return only valid JSON.",
            original_output=(
                '```json\n{"status":"online"}\n```'
            ),
            evaluate_quality=False
        )

        with patch(
            "app.semantic_guard.evaluate_semantics"
        ) as evaluator:

            result = run_guarded_repair(
                request,
                allow_semantic_cloud=True
            )

            evaluator.assert_not_called()

        self.assertTrue(
            result["accepted_repair"]
        )

        self.assertEqual(
            result["metrics"]["observed_total_tokens"],
            0
        )

        self.assertEqual(
            result["recommended_output"],
            '{"status":"online"}'
        )

    def test_original_preserved_without_approval(self):

        request = RepairRequest(
            prompt="Use exactly 5 words.",
            expected_result="Use exactly 5 words.",
            original_output="AI learns patterns.",
            evaluate_quality=False
        )

        result = run_guarded_repair(request)

        self.assertFalse(
            result["accepted_repair"]
        )

        self.assertEqual(
            result["recommended_output"],
            "AI learns patterns."
        )

        self.assertEqual(
            result["metrics"]["repair_calls"], 0
        )

    def test_already_compliant(self):

        request = RepairRequest(
            prompt="Use exactly 3 words.",
            expected_result="Use exactly 3 words.",
            original_output="AI learns patterns.",
            evaluate_quality=False
        )

        result = run_guarded_repair(request)

        self.assertEqual(
            result["recommendation"]["decision"],
            "keep_original"
        )

        self.assertEqual(
            result["metrics"]["semantic_calls"], 0
        )


if __name__ == "__main__":
    unittest.main()
