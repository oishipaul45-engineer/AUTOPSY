import unittest

from unittest.mock import patch, Mock

from app.repair import RepairRequest
from app.hybrid import extract_constraints, validate_output

from app.semantic_recovery import (
    recovery_eligible,
    run_semantic_recovery
)


class SARTests(unittest.TestCase):

    def setUp(self):

        self.request = RepairRequest(

            prompt="Explain solar energy in exactly 10 words.",

            expected_result="Return exactly 10 words.",

            original_output=(
                "Solar energy reduces dependence on fossil fuels."
            ),

            max_attempts=1,

            evaluate_quality=False
        )

        self.constraints = extract_constraints(
            self.request.prompt,
            self.request.expected_result
        )

        self.candidate = self.record(
            "Solar energy completely eliminates all dependence on fossil fuels worldwide."
        )

        self.contextual = self.assessment(
            "material_regression"
        )

        self.client = Mock()


    def record(self, output):

        return {

            "output": output,

            "finish_reason": "STOP",

            "total_tokens": 100,

            "validation": validate_output(
                output,
                self.constraints
            )
        }


    def assessment(self, verdict):

        return {

            "status": "evaluated",

            "contextual_assessment": {

                "verdict": verdict,

                "issues": [
                    {
                        "category": "unsupported_addition",
                        "severity": "material",
                        "explanation": "Unsupported absolute claim."
                    }
                ] if verdict == "material_regression" else [],

                "explanation": "Simulated assessment."
            },

            "metrics": {
                "external_calls": 1,
                "observed_tokens": 200
            }
        }


    def test_material_regression_eligible(self):

        self.assertTrue(
            recovery_eligible(
                self.candidate,
                self.contextual
            )
        )


    def test_preserved_candidate_not_eligible(self):

        self.assertFalse(
            recovery_eligible(
                self.candidate,
                self.assessment("preserved")
            )
        )


    def test_missing_assessment_not_eligible(self):

        self.assertFalse(
            recovery_eligible(self.candidate, None)
        )


    def test_invalid_candidate_not_eligible(self):

        self.assertFalse(
            recovery_eligible(
                self.record("Solar energy."),
                self.contextual
            )
        )


    def test_no_approval_no_generation(self):

        with patch(
            "app.semantic_recovery.generate_recovery"
        ) as generation:

            result = run_semantic_recovery(
                self.client,
                self.request,
                self.candidate,
                self.contextual
            )

        self.assertEqual(
            result["status"],
            "approval_required"
        )

        generation.assert_not_called()


    def test_successful_recovery(self):

        recovered = self.record(
            "Solar energy helps reduce dependence on traditional fossil fuel sources."
        )

        with patch(
            "app.semantic_recovery.generate_recovery",
            return_value=recovered
        ):

            with patch(
                "app.semantic_recovery.evaluate_semantics",
                return_value=self.assessment("preserved")
            ):

                result = run_semantic_recovery(
                    self.client,
                    self.request,
                    self.candidate,
                    self.contextual,
                    approved=True
                )

        self.assertTrue(result["accepted"])

        self.assertEqual(
            result["recommended_output"],
            recovered["output"]
        )

        self.assertEqual(
            result["metrics"]["observed_tokens"],
            300
        )


    def test_failed_mechanical_recovery_skips_judge(self):

        recovered = self.record("Solar energy.")

        with patch(
            "app.semantic_recovery.generate_recovery",
            return_value=recovered
        ):

            with patch(
                "app.semantic_recovery.evaluate_semantics"
            ) as judge:

                result = run_semantic_recovery(
                    self.client,
                    self.request,
                    self.candidate,
                    self.contextual,
                    approved=True
                )

        self.assertEqual(
            result["status"],
            "mechanical_failure"
        )

        self.assertFalse(result["accepted"])

        judge.assert_not_called()


    def test_repeated_regression_rejected(self):

        with patch(
            "app.semantic_recovery.generate_recovery",
            return_value=self.candidate
        ):

            with patch(
                "app.semantic_recovery.evaluate_semantics",
                return_value=self.contextual
            ):

                result = run_semantic_recovery(
                    self.client,
                    self.request,
                    self.candidate,
                    self.contextual,
                    approved=True
                )

        self.assertFalse(result["accepted"])

        self.assertEqual(
            result["recommended_output"],
            self.request.original_output
        )


    def test_provider_failure_is_reported(self):

        with patch(
            "app.semantic_recovery.generate_recovery",
            side_effect=RuntimeError("Provider failure")
        ):

            result = run_semantic_recovery(
                self.client,
                self.request,
                self.candidate,
                self.contextual,
                approved=True
            )

        self.assertEqual(
            result["status"],
            "recovery_failed"
        )

        self.assertIsNone(
            result["metrics"]["observed_tokens"]
        )

        self.assertFalse(result["accepted"])


if __name__ == "__main__":
    unittest.main()
