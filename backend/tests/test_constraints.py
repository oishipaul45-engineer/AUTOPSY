import unittest

from app.hybrid import (
    extract_constraints,
    validate_output,
    detect_conflicts,
    hybrid_score
)


class ConstraintTests(unittest.TestCase):

    def validate(self, prompt, output):
        constraints = extract_constraints(prompt, "")
        return validate_output(output, constraints)

    def test_exact_word_count(self):
        result = self.validate(
            "Use exactly 3 words.",
            "Intelligence requires evidence."
        )
        self.assertEqual(result["compliance_score"], 100)

    def test_incorrect_word_count(self):
        result = self.validate(
            "Use exactly 5 words.",
            "This response fails."
        )
        self.assertEqual(result["compliance_score"], 0)

    def test_upper_word_boundary(self):
        result = self.validate(
            "Use under 3 words.",
            "Two words"
        )
        self.assertEqual(result["compliance_score"], 100)

    def test_strict_boundary_failure(self):
        result = self.validate(
            "Use under 3 words.",
            "Three words here"
        )
        self.assertEqual(result["compliance_score"], 0)

    def test_character_count(self):
        result = self.validate(
            "Use exactly 5 characters.",
            "Hello"
        )
        self.assertEqual(result["compliance_score"], 100)

    def test_unicode_character_count(self):
        result = self.validate(
            "Use exactly 1 character.",
            "\u00e9"
        )
        self.assertEqual(result["character_count"], 1)
        self.assertEqual(result["compliance_score"], 100)

    def test_valid_json(self):
        result = self.validate(
            "Return valid JSON.",
            '{"status":"online"}'
        )
        self.assertEqual(result["compliance_score"], 100)

    def test_invalid_json(self):
        result = self.validate(
            "Return valid JSON.",
            '{"status":}'
        )
        self.assertEqual(result["compliance_score"], 0)

    def test_nonstandard_json_constant(self):
        result = self.validate(
            "Return valid JSON.",
            '{"value":NaN}'
        )
        self.assertEqual(result["compliance_score"], 0)

    def test_required_phrase(self):
        result = self.validate(
            'Must include "trust".',
            "Teamwork requires trust."
        )
        self.assertEqual(result["compliance_score"], 100)

    def test_phrase_boundary(self):
        result = self.validate(
            'Must include "trust".',
            "Distrust causes problems."
        )
        self.assertEqual(result["compliance_score"], 0)

    def test_prohibited_phrase(self):
        result = self.validate(
            'Never use "perfect".',
            "This is perfect."
        )
        self.assertEqual(result["compliance_score"], 0)

    def test_case_insensitive_phrase(self):
        result = self.validate(
            'Must include "trust".',
            "TRUST matters."
        )
        self.assertEqual(result["compliance_score"], 100)

    def test_constraint_deduplication(self):
        constraints = extract_constraints(
            "Use exactly 10 words.",
            "Use exactly 10 words."
        )
        self.assertEqual(len(constraints), 1)

    def test_numeric_conflict(self):
        constraints = extract_constraints(
            "Use exactly 50 words. Use under 20 words.",
            ""
        )
        self.assertEqual(len(detect_conflicts(constraints)), 1)

    def test_compatible_constraints(self):
        constraints = extract_constraints(
            "Use at least 5 words and at most 10 words.",
            ""
        )
        self.assertEqual(detect_conflicts(constraints), [])

    def test_no_supported_constraints(self):
        result = self.validate(
            "Explain artificial intelligence.",
            "AI helps computers learn."
        )
        self.assertIsNone(result["compliance_score"])

    def test_truncation_detection(self):
        result = validate_output(
            "Incomplete response",
            [],
            "MAX_TOKENS"
        )
        self.assertTrue(result["truncated"])

    def test_hybrid_scoring(self):
        evaluation = {
            "relevance": 100,
            "clarity": 100,
            "completeness": 100,
            "adherence": 100
        }

        result = hybrid_score(
            evaluation,
            {"compliance_score": 0}
        )

        self.assertEqual(result["hybrid_score"], 75)


if __name__ == "__main__":
    unittest.main()
