import unittest
from unittest.mock import patch

from test_semantic_recovery import SARTests
from app.semantic_recovery import run_semantic_recovery


class SAREdgeTests(unittest.TestCase):

    setUp = SARTests.setUp
    record = SARTests.record
    assessment = SARTests.assessment

    def recover(self, candidate=None, contextual=None, approved=True):

        return run_semantic_recovery(
            self.client,
            self.request,
            candidate if candidate is not None else self.candidate,
            contextual if contextual is not None else self.contextual,
            approved=approved
        )

    def good_candidate(self):

        return self.record(
            "Solar energy helps reduce our overall dependence on fossil fuels."
        )

    def test_uncertain_initial_verdict_skips_recovery(self):

        with patch(
            "app.semantic_recovery.generate_recovery"
        ) as generation:

            result = self.recover(
                contextual=self.assessment("uncertain")
            )

        self.assertEqual(result["status"], "not_eligible")
        generation.assert_not_called()

    def test_minor_drift_does_not_trigger_recovery(self):

        with patch(
            "app.semantic_recovery.generate_recovery"
        ) as generation:

            result = self.recover(
                contextual=self.assessment("minor_drift")
            )

        self.assertFalse(result["eligible"])
        generation.assert_not_called()

    def test_failed_initial_assessment_skips_recovery(self):

        with patch(
            "app.semantic_recovery.generate_recovery"
        ) as generation:

            result = self.recover(
                contextual={"status": "evaluation_failed"}
            )

        self.assertEqual(result["status"], "not_eligible")
        generation.assert_not_called()

    def test_truncated_initial_candidate_is_rejected(self):

        candidate = dict(self.candidate)
        candidate["finish_reason"] = "MAX_TOKENS"

        with patch(
            "app.semantic_recovery.generate_recovery"
        ) as generation:

            result = self.recover(candidate=candidate)

        self.assertFalse(result["eligible"])
        generation.assert_not_called()

    def test_original_is_retained_without_approval(self):

        result = self.recover(approved=False)

        self.assertEqual(
            result["recommended_output"],
            self.request.original_output
        )

    def test_missing_client_never_generates(self):

        with patch(
            "app.semantic_recovery.generate_recovery"
        ) as generation:

            result = run_semantic_recovery(
                None,
                self.request,
                self.candidate,
                self.contextual,
                approved=True
            )

        self.assertEqual(result["status"], "provider_unavailable")
        generation.assert_not_called()

    def test_uncertain_reassessment_retains_original(self):

        with patch(
            "app.semantic_recovery.generate_recovery",
            return_value=self.good_candidate()
        ), patch(
            "app.semantic_recovery.evaluate_semantics",
            return_value=self.assessment("uncertain")
        ):

            result = self.recover()

        self.assertFalse(result["accepted"])
        self.assertEqual(
            result["recommended_output"],
            self.request.original_output
        )

    def test_failed_reassessment_retains_original(self):

        failed = {
            "status": "evaluation_failed",
            "metrics": {
                "external_calls": 1,
                "observed_tokens": None
            }
        }

        with patch(
            "app.semantic_recovery.generate_recovery",
            return_value=self.good_candidate()
        ), patch(
            "app.semantic_recovery.evaluate_semantics",
            return_value=failed
        ):

            result = self.recover()

        self.assertEqual(
            result["status"],
            "semantic_evaluation_failed"
        )
        self.assertFalse(result["accepted"])

    def test_high_local_risk_prevents_acceptance(self):

        with patch(
            "app.semantic_recovery.generate_recovery",
            return_value=self.good_candidate()
        ), patch(
            "app.semantic_recovery.evaluate_semantics",
            return_value=self.assessment("preserved")
        ), patch(
            "app.semantic_recovery.assess_preservation",
            return_value={"risk": "high"}
        ):

            result = self.recover()

        self.assertFalse(result["accepted"])
        self.assertEqual(
            result["recommendation"]["decision"],
            "review"
        )

    def test_conflicting_requirements_prevent_generation(self):

        self.request = self.request.model_copy(
            update={
                "prompt": "Return exactly 10 words.",
                "expected_result": "Return exactly 5 words."
            }
        )

        with patch(
            "app.semantic_recovery.generate_recovery"
        ) as generation:

            result = self.recover()

        self.assertEqual(
            result["status"],
            "conflicting_constraints"
        )
        generation.assert_not_called()


if __name__ == "__main__":
    unittest.main()
