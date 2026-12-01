import json
import unittest

from types import SimpleNamespace
from unittest.mock import patch, MagicMock

from app.semantic_evaluator import (
    evaluate_semantics,
    SemanticAssessment
)


def assessment():

    return {
        "verdict": "preserved",
        "meaning_preservation": 100,
        "information_retention": 100,
        "factual_consistency": 100,
        "task_alignment": 100,
        "issues": [],
        "explanation": "Meaning retained."
    }


def mock_client(data):

    client = MagicMock()

    client.models.generate_content.return_value = (
        SimpleNamespace(
            text=json.dumps(data),
            usage_metadata=SimpleNamespace(
                total_token_count=150
            )
        )
    )

    return client


class SemanticEvaluatorTests(unittest.TestCase):

    def test_cloud_approval(self):

        with patch(
            "app.semantic_evaluator.get_client"
        ) as client:

            result = evaluate_semantics(
                "Explain AI.",
                "AI learns patterns.",
                "AI learns useful patterns."
            )

            client.assert_not_called()

        self.assertEqual(
            result["status"],
            "cloud_approval_required"
        )

        self.assertEqual(
            result["metrics"]["external_calls"], 0
        )

    def test_valid_assessment(self):

        client = mock_client(assessment())

        with patch(
            "app.semantic_evaluator.get_client",
            return_value=client
        ):

            result = evaluate_semantics(
                "Explain AI.",
                "AI learns patterns.",
                "AI learns patterns.",
                allow_cloud=True
            )

        self.assertEqual(
            result["status"], "evaluated"
        )

        self.assertEqual(
            result["metrics"]["observed_tokens"], 150
        )

        client.close.assert_called_once()

    def test_invalid_score(self):

        data = assessment()

        data["factual_consistency"] = 150

        with self.assertRaises(ValueError):

            SemanticAssessment.model_validate(data)

    def test_non_integer_score(self):

        data = assessment()

        data["factual_consistency"] = "100"

        with self.assertRaises(ValueError):

            SemanticAssessment.model_validate(data)

    def test_invalid_verdict(self):

        data = assessment()

        data["verdict"] = "perfectly_verified"

        with self.assertRaises(ValueError):

            SemanticAssessment.model_validate(data)

    def test_material_regression(self):

        data = assessment()

        data["verdict"] = "material_regression"

        data["factual_consistency"] = 20

        data["issues"] = [{
            "category": "factual_change",
            "severity": "material",
            "explanation": "Changed numerical value."
        }]

        with patch(
            "app.semantic_evaluator.get_client",
            return_value=mock_client(data)
        ):

            result = evaluate_semantics(
                "Report accuracy.",
                "Accuracy is 80%.",
                "Accuracy is 99%.",
                allow_cloud=True
            )

        self.assertEqual(
            result["contextual_assessment"]["verdict"],
            "material_regression"
        )

    def test_contradictory_verdict(self):

        data = assessment()

        data["issues"] = [{
            "category": "factual_change",
            "severity": "material",
            "explanation": "Changed a fact."
        }]

        with patch(
            "app.semantic_evaluator.get_client",
            return_value=mock_client(data)
        ):

            result = evaluate_semantics(
                "Explain AI.",
                "Original statement.",
                "Changed statement.",
                allow_cloud=True
            )

        self.assertEqual(
            result["status"],
            "evaluation_failed"
        )

    def test_provider_failure(self):

        client = MagicMock()

        client.models.generate_content.side_effect = (
            RuntimeError("Provider unavailable")
        )

        with patch(
            "app.semantic_evaluator.get_client",
            return_value=client
        ):

            result = evaluate_semantics(
                "Explain AI.",
                "Original statement.",
                "Revised statement.",
                allow_cloud=True
            )

        self.assertEqual(
            result["status"],
            "evaluation_failed"
        )

        self.assertIsNone(
            result["contextual_assessment"]
        )

        client.close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
