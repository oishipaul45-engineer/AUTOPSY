import unittest

from unittest.mock import patch, MagicMock

from app.repair import RepairRequest
from app.hybrid import extract_constraints, validate_output

from app.repair_adaptive import (
    choose_strategy,
    run_adaptive
)


def request(prompt, output, attempts=2):

    return RepairRequest(
        prompt=prompt,
        expected_result=prompt,
        original_output=output,
        max_attempts=attempts,
        evaluate_quality=False
    )


class AdaptiveRepairTests(unittest.TestCase):

    def test_single_word_constraint_uses_lite(self):

        prompt = "Explain AI in exactly 5 words."

        validation = validate_output(
            "AI learns patterns.",
            extract_constraints(prompt, prompt)
        )

        self.assertEqual(
            choose_strategy(validation),
            "lite"
        )

    def test_multiple_constraints_use_full(self):

        prompt = (
            'Explain AI in exactly 5 words. '
            'Must include "learning".'
        )

        validation = validate_output(
            "AI learns patterns.",
            extract_constraints(prompt, prompt)
        )

        self.assertEqual(
            choose_strategy(validation),
            "full"
        )

    def test_already_compliant(self):

        result = run_adaptive(
            request(
                "Use exactly 3 words.",
                "AI learns patterns."
            )
        )

        self.assertEqual(
            result["status"],
            "already_compliant"
        )

        self.assertEqual(
            result["metrics"]["repair_calls"], 0
        )

    def test_local_json_repair(self):

        with patch(
            "app.repair_adaptive.get_client"
        ) as client:

            result = run_adaptive(
                request(
                    "Return only valid JSON.",
                    '```json\n{"status":"online"}\n```'
                )
            )

            client.assert_not_called()

        self.assertEqual(
            result["status"],
            "verified_repair"
        )

        self.assertEqual(
            result["selected_strategy"], "local"
        )

        self.assertEqual(
            result["metrics"]["observed_repair_tokens"], 0
        )

    def test_conflict_stops_execution(self):

        result = run_adaptive(
            request(
                "Use exactly 50 words. Use under 20 words.",
                "Example response."
            ),
            allow_cloud=True
        )

        self.assertEqual(
            result["status"],
            "conflicting_constraints"
        )

        self.assertEqual(
            result["metrics"]["repair_calls"], 0
        )

    def test_cloud_requires_approval(self):

        with patch(
            "app.repair_adaptive.get_client"
        ) as client:

            result = run_adaptive(
                request(
                    "Use exactly 5 words.",
                    "AI learns patterns."
                )
            )

            client.assert_not_called()

        self.assertEqual(
            result["status"],
            "cloud_approval_required"
        )

    def test_unsupported_constraints(self):

        result = run_adaptive(
            request(
                "Explain intelligence clearly.",
                "Example response."
            )
        )

        self.assertEqual(
            result["status"],
            "no_supported_constraints"
        )

    def test_lite_success(self):

        prompt = "Use exactly 5 words."

        candidate = {
            "output": "AI learns patterns from data.",
            "total_tokens": 100,
            "validation": validate_output(
                "AI learns patterns from data.",
                extract_constraints(prompt, prompt)
            )
        }

        with patch(
            "app.repair_adaptive.get_client",
            return_value=MagicMock()
        ), patch(
            "app.repair_adaptive.generate_lite",
            return_value=candidate
        ):

            result = run_adaptive(
                request(prompt, "AI learns patterns."),
                allow_cloud=True
            )

        self.assertEqual(
            result["status"], "verified_repair"
        )

        self.assertEqual(
            result["selected_strategy"], "lite"
        )

        self.assertEqual(
            result["metrics"]["repair_calls"], 1
        )

    def test_lite_fallback_to_full(self):

        prompt = "Use exactly 5 words."

        constraints = extract_constraints(prompt, prompt)

        failed = {
            "output": "AI learns patterns.",
            "total_tokens": 100,
            "validation": validate_output(
                "AI learns patterns.",
                constraints
            )
        }

        success = {
            "output": "AI learns patterns from data.",
            "total_tokens": 200,
            "validation": validate_output(
                "AI learns patterns from data.",
                constraints
            )
        }

        with patch(
            "app.repair_adaptive.get_client",
            return_value=MagicMock()
        ), patch(
            "app.repair_adaptive.generate_lite",
            return_value=failed
        ), patch(
            "app.repair_adaptive.generate_repair",
            return_value=success
        ):

            result = run_adaptive(
                request(prompt, "AI learns patterns."),
                allow_cloud=True
            )

        self.assertEqual(
            result["status"], "verified_repair"
        )

        self.assertEqual(
            result["selected_strategy"], "full"
        )

        self.assertEqual(
            result["metrics"]["repair_calls"], 2
        )

        self.assertEqual(
            result["metrics"]["observed_repair_tokens"], 300
        )

    def test_provider_failure_preserves_original(self):

        with patch(
            "app.repair_adaptive.get_client",
            return_value=MagicMock()
        ), patch(
            "app.repair_adaptive.generate_lite",
            side_effect=RuntimeError("Provider unavailable")
        ):

            result = run_adaptive(
                request(
                    "Use exactly 5 words.",
                    "AI learns patterns."
                ),
                allow_cloud=True
            )

        self.assertEqual(
            result["status"], "provider_failure"
        )

        self.assertEqual(
            result["selected"]["output"],
            "AI learns patterns."
        )

        self.assertFalse(
            result["metrics"]["complete_token_accounting"]
        )

    def test_attempt_budget(self):

        prompt = "Use exactly 5 words."

        failed = {
            "output": "AI learns patterns.",
            "total_tokens": 100,
            "validation": validate_output(
                "AI learns patterns.",
                extract_constraints(prompt, prompt)
            )
        }

        with patch(
            "app.repair_adaptive.get_client",
            return_value=MagicMock()
        ), patch(
            "app.repair_adaptive.generate_lite",
            return_value=failed
        ), patch(
            "app.repair_adaptive.generate_repair",
            return_value=failed
        ) as full:

            result = run_adaptive(
                request(
                    prompt,
                    "AI learns patterns.",
                    attempts=1
                ),
                allow_cloud=True
            )

            full.assert_not_called()

        self.assertEqual(
            result["metrics"]["repair_calls"], 1
        )

        self.assertEqual(
            result["status"], "unresolved"
        )

        self.assertEqual(
            result["selected"]["id"], "ORIGINAL"
        )


if __name__ == "__main__":
    unittest.main()
