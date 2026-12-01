import unittest

from app.semantic_preservation import (
    tokenize,
    cosine_similarity,
    information_retention,
    extract_numbers,
    numerical_consistency,
    detect_negation_change,
    detect_absolute_claims,
    assess_preservation
)


class SemanticPreservationTests(unittest.TestCase):

    def test_identical_response(self):

        text = "Solar panels convert sunlight into electricity."

        result = assess_preservation(text, text)

        self.assertEqual(result["risk"], "low")

        self.assertEqual(
            result["lexical_preservation_index"],
            100.0
        )

    def test_case_change(self):

        result = assess_preservation(
            "Artificial Intelligence",
            "artificial intelligence"
        )

        self.assertEqual(result["risk"], "low")

    def test_punctuation_change(self):

        result = assess_preservation(
            "AI learns patterns.",
            "AI learns patterns!"
        )

        self.assertEqual(
            result["lexical_similarity"], 1.0
        )

