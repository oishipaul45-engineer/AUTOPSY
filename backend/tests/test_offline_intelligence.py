import unittest

from unittest.mock import patch

from app.offline_prediction import run_local_prediction
from app.offline import OfflineRequest, diagnose


class OfflineIntelligenceTests(unittest.TestCase):

    def test_local_classifier_without_network(self):

        with patch(
            "socket.socket.connect",
            side_effect=AssertionError("Network forbidden")
        ), patch(
            "socket.socket.connect_ex",
            side_effect=AssertionError("Network forbidden")
        ):

            result = run_local_prediction(
                "Explain artificial intelligence."
            )

        self.assertEqual(
            result["status"], "available", result
        )

        self.assertEqual(
            len(result["prediction"]["risks"]), 6
        )

        self.assertEqual(result["external_api_calls"], 0)

    def test_prediction_score_ranges(self):

        result = run_local_prediction(
            "Give me the complete code."
        )

        self.assertEqual(
            result["status"], "available", result
        )

        for risk in result["prediction"]["risks"]:

            self.assertGreaterEqual(risk["score"], 0)
            self.assertLessEqual(risk["score"], 1)

            self.assertGreaterEqual(risk["threshold"], 0)
            self.assertLessEqual(risk["threshold"], 1)

    def test_hybrid_contradiction_detection(self):

        result = run_local_prediction(
            "Use exactly 50 words. Use under 20 words."
        )

        self.assertEqual(
            result["status"], "available", result
        )

        risks = result["prediction"]["risks"]

        matching = [
            r for r in risks
            if r["label"] == "conflicting_instructions"
        ]

        self.assertEqual(len(matching), 1)
        self.assertTrue(matching[0]["flagged"])
        self.assertTrue(matching[0]["rule_flagged"])

    def test_uncertainty_conflict_status(self):

        result = run_local_prediction(
            "Use exactly 50 words. Use under 20 words."
        )

        self.assertEqual(
            result["status"], "available", result
        )

        self.assertEqual(
            result["prediction"]["uncertainty"]["status"],
            "explicit_conflict_detected"
        )

    def test_missing_model_fallback(self):

        with patch(
            "app.offline_prediction.get_model",
            side_effect=FileNotFoundError()
        ):

            result = run_local_prediction(
                "Explain artificial intelligence."
            )

        self.assertEqual(result["status"], "unavailable")
        self.assertEqual(result["external_api_calls"], 0)

    def test_complete_offline_diagnostics(self):

        request = OfflineRequest(
            prompt="Return valid JSON.",
            output='```json\n{"status":"online"}\n```'
        )

        with patch(
            "socket.socket.connect",
            side_effect=AssertionError("Network forbidden")
        ), patch(
            "socket.socket.connect_ex",
            side_effect=AssertionError("Network forbidden")
        ):

            result = diagnose(request)

        self.assertEqual(
            result["status"],
            "verified_local_repair"
        )

        self.assertEqual(result["external_api_calls"], 0)
        self.assertEqual(result["external_api_tokens"], 0)

        self.assertEqual(
            result["afpm"]["status"],
            "available"
        )

        self.assertEqual(
            result["after"]["compliance_score"],
            100
        )

    def test_diagnostics_without_model(self):

        request = OfflineRequest(
            prompt="Return valid JSON.",
            output='```json\n{"ok":true}\n```'
        )

        with patch(
            "app.offline_prediction.get_model",
            side_effect=FileNotFoundError()
        ):

            result = diagnose(request)

        self.assertEqual(
            result["status"],
            "verified_local_repair"
        )

        self.assertEqual(
            result["afpm"]["status"],
            "unavailable"
        )


if __name__ == "__main__":
    unittest.main()
