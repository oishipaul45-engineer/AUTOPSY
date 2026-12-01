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

    def test_number_extraction(self):

        self.assertEqual(
            extract_numbers(
                "Population 1,000 with 15% growth."
            ),
            ["1000", "15%"]
        )

    def test_number_format_normalization(self):

        result = numerical_consistency(
            "The value is 1,000.",
            "The value is 1000."
        )

        self.assertFalse(result["changed"])

    def test_decimal_normalization(self):

        self.assertEqual(
            extract_numbers("Value 5.00"),
            ["5"]
        )

    def test_number_change(self):

        result = assess_preservation(
            "The system processes 100 requests.",
            "The system processes 500 requests."
        )

        self.assertEqual(result["risk"], "high")

    def test_removed_number(self):

        result = numerical_consistency(
            "The system processes 100 requests.",
            "The system processes requests."
        )

        self.assertEqual(
            result["removed_numbers"], ["100"]
        )

    def test_added_number(self):

        result = numerical_consistency(
            "The system processes requests.",
            "The system processes 200 requests."
        )

        self.assertEqual(
            result["introduced_numbers"], ["200"]
        )

    def test_percentage_change(self):

        result = assess_preservation(
            "Accuracy is 85%.",
            "Accuracy is 99%."
        )

        self.assertEqual(result["risk"], "high")

    def test_negation_removed(self):

        result = assess_preservation(
            "The device is not safe.",
            "The device is safe."
        )

        self.assertEqual(result["risk"], "high")

    def test_negation_added(self):

        result = detect_negation_change(
            "The device works.",
            "The device does not work."
        )

        self.assertTrue(result["changed"])

    def test_contraction_negation(self):

        self.assertIn(
            "not",
            tokenize("The device isn't safe.")
        )

    def test_absolute_claim(self):

        result = detect_absolute_claims(
            "Solar energy produces electricity.",
            "Solar energy produces completely clean electricity."
        )

        self.assertIn("completely", result)

    def test_information_loss(self):

        result = information_retention(
            "Solar energy provides renewable electricity.",
            "Solar energy."
        )

        self.assertLess(result["retention"], 1.0)

    def test_unrelated_output(self):

        result = assess_preservation(
            "Solar panels convert sunlight into electricity.",
            "Cats enjoy sleeping indoors."
        )

        self.assertEqual(result["risk"], "review")

    def test_empty_repair(self):

        result = assess_preservation(
            "Preserve this information.",
            ""
        )

        self.assertEqual(result["risk"], "high")

    def test_zero_cloud_cost(self):

        result = assess_preservation(
            "AI learns patterns.",
            "AI learns useful patterns."
        )

        self.assertEqual(
            result["metrics"]["external_calls"], 0
        )

        self.assertEqual(
            result["metrics"]["total_tokens"], 0
        )

        self.assertEqual(
            result["semantic_verdict"],
            "not_established"
        )


if __name__ == "__main__":
    unittest.main()
