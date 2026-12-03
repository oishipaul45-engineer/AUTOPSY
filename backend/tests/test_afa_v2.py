import unittest

from unittest.mock import patch

from app.afa import (
    AFAInput,
    local_report,
    semantic_reflection,
    MAX_CALLS
)

from app.hybrid import (
    extract_constraints,
    validate_output
)


def make_input(prompt, output):

    return AFAInput(
        prompt=prompt,
        expected_result=prompt,
        failed_output=output
    )


def candidate(prompt, output):

    constraints = extract_constraints(
        prompt,
        prompt
    )

    return {
        "output": output,
        "validation": validate_output(
            output,
            constraints
        )
    }


class AFAV2Tests(unittest.TestCase):

    def diagnose(self, prompt, output):

        with patch(
            "app.afa.run_local_prediction",
            return_value={
                "status": "unavailable"
            }
        ):

            return local_report(
                make_input(prompt, output)
            )

    def test_agent_version(self):

        report = self.diagnose(
            "Return exactly 5 words.",
            "AI learns patterns."
        )

        self.assertEqual(
            report["version"], "AFA-V4"
        )

    def test_lite_strategy(self):

        report = self.diagnose(
            "Return exactly 5 words.",
            "AI learns patterns."
        )

        self.assertEqual(
            report["adaptive_strategy"], "lite"
        )

    def test_full_strategy(self):

        report = self.diagnose(
            'Return exactly 5 words. Must include "data".',
            "AI learns patterns."
        )

        self.assertEqual(
            report["adaptive_strategy"], "full"
        )

    def test_conflicting_strategy(self):

        report = self.diagnose(
            "Return exactly 5 words. Use under 3 words.",
            "AI learns patterns."
        )

        self.assertEqual(
            report["adaptive_strategy"], "blocked"
        )

        self.assertFalse(
            report["cloud_eligible"]
        )

    def test_local_semantic_reflection(self):

        report = self.diagnose(
            "Return only valid JSON.",
            '```json\n{"ok":true}\n```'
        )

        reflection = report["semantic_reflection"]

        self.assertEqual(
            report["adaptive_strategy"], "local"
        )

        self.assertTrue(
            reflection["accepted_repair"]
        )

        self.assertEqual(
            reflection["recommended_output"],
            '{"ok":true}'
        )

        self.assertEqual(
            reflection["external_calls"], 0
        )

    def test_cloud_candidate_remains_unverified(self):

        result = semantic_reflection(
            "AI learns patterns.",
            candidate(
                "Return exactly 5 words.",
                "AI learns patterns from data."
            )
        )

        self.assertTrue(
            result["mechanical_pass"]
        )

        self.assertFalse(
            result["accepted_repair"]
        )

        self.assertEqual(
            result["recommendation"]["decision"],
            "review"
        )

        self.assertEqual(
            result["recommended_output"],
            "AI learns patterns."
        )

    def test_numerical_regression_flagged(self):

        result = semantic_reflection(
            "Accuracy is 80 percent.",
            candidate(
                "Return exactly 4 words.",
                "Accuracy is 99 percent."
            )
        )

        self.assertEqual(
            result["assessment"]["risk"],
            "high"
        )

        self.assertFalse(
            result["accepted_repair"]
        )

    def test_original_budget_preserved(self):

        report = self.diagnose(
            "Return exactly 5 words.",
            "AI learns patterns."
        )

        self.assertEqual(MAX_CALLS, 1)

        self.assertEqual(
            report["budget"]["max_external_calls"], 1
        )

        self.assertEqual(
            report["budget"]["calls_attempted"], 0
        )


if __name__ == "__main__":
    unittest.main()
