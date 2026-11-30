import unittest

from afpm.structural import analyze_structure


class StructuralTests(unittest.TestCase):

    def flags(self, prompt):
        return analyze_structure(prompt)["rule_flags"]

    def test_numeric_contradiction(self):

        self.assertIn(
            "conflicting_instructions",
            self.flags(
                "Use exactly 50 words. Use under 20 words."
            )
        )

    def test_phrase_contradiction(self):

        self.assertIn(
            "conflicting_instructions",
            self.flags(
                'Must include "trust". Never use "trust".'
            )
        )

    def test_unresolved_reference(self):

        self.assertIn(
            "missing_context",
            self.flags("Give me the complete code.")
        )

    def test_vague_instruction(self):

        self.assertIn(
            "ambiguous_requirements",
            self.flags("Make the design better.")
        )

    def test_repeated_instruction(self):

        self.assertIn(
            "redundant_instructions",
            self.flags(
                "Explain artificial intelligence. "
                "Explain artificial intelligence."
            )
        )

    def test_clear_prompt(self):

        self.assertEqual(
            self.flags(
                "Explain photosynthesis in exactly 30 words."
            ),
            []
        )

    def test_compatible_numeric_limits(self):

        self.assertNotIn(
            "conflicting_instructions",
            self.flags(
                "Use at least 10 words and at most 20 words."
            )
        )

    def test_evidence_contains_explanation(self):

        result = analyze_structure(
            "Use exactly 50 words. Use under 20 words."
        )

        self.assertTrue(result["evidence"])

        for item in result["evidence"]:

            self.assertTrue(item["rule"])
            self.assertTrue(item["explanation"])
            self.assertTrue(item["label"])


if __name__ == "__main__":
    unittest.main()
