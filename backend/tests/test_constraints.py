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
