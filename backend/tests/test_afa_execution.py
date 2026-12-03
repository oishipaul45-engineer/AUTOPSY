import json
import unittest

from types import SimpleNamespace
from unittest.mock import patch

import test_afa as fixtures


class AFAExecutionTests(unittest.TestCase):

    setUp = fixtures.AFATests.setUp

    tearDown = fixtures.AFATests.tearDown

    headers = fixtures.AFATests.headers

    def assessment(self, verdict):

        return json.dumps({

            "verdict": verdict,

            "meaning_preservation": 70 if verdict == "material_regression" else 100,

            "information_retention": 100,

            "factual_consistency": 70 if verdict == "material_regression" else 100,

            "task_alignment": 100,

            "issues": [

                {
                    "category": "unsupported_addition",
                    "severity": "material",
                    "explanation": "Unsupported absolute claim."
                }

            ] if verdict == "material_regression" else [],

            "explanation": "Controlled test assessment."
        })


    def response(self, text):

        return SimpleNamespace(

            text=text,

            candidates=[],

            usage_metadata=SimpleNamespace(

                prompt_token_count=100,

                candidates_token_count=20,

                total_token_count=120
            )
        )


    def execute(self, outputs, fallback=True,
                contextual=True, recovery=True):

        data = {

            "prompt": "Explain solar energy in exactly 10 words.",

            "failed_output": "Solar energy reduces dependence on fossil fuels.",

            "expected_result": "Exactly 10 words. Preserve the original meaning."
        }

        plan = self.client.post(

            "/api/afa/plans",

            json=data,

            headers=self.headers(self.alice)
        )

        self.assertEqual(plan.status_code, 201, plan.text)

        plan_id = plan.json()["plan_id"]

        responses = iter(outputs)

        client = fixtures.FakeClient()

        client.models.generate_content = (
            lambda **kwargs: self.response(next(responses))
        )

        with patch(
            "app.afa.get_client",
            return_value=client
        ):

            response = self.client.post(

                "/api/afa/plans/" + plan_id + "/execute",

                headers=self.headers(self.alice),

                json={
                    "approved": True,
                    "allow_fallback": fallback,
                    "allow_contextual": contextual,
                    "allow_recovery": recovery
                }
            )

        self.assertEqual(
            response.status_code, 200, response.text
        )

        return response.json()


    def test_complete_five_request_execution(self):

        report = self.execute([

            "Solar energy.",

            "Solar energy completely eliminates all dependence on fossil fuels worldwide.",

            self.assessment("material_regression"),

            "Solar energy helps reduce our overall dependence on fossil fuels.",

            self.assessment("preserved")
        ])

        self.assertEqual(
            report["budget"]["calls_attempted"], 5
        )

        self.assertEqual(
            report["budget"]["total_tokens"], 600
        )

        self.assertEqual(
            report["budget"]["repair_calls"], 2
        )

        self.assertEqual(
            report["budget"]["recovery_calls"], 1
        )

        self.assertEqual(
            report["budget"]["reassessment_calls"], 1
        )

        self.assertTrue(
            report["semantic_recovery"]["accepted"]
        )

        self.assertTrue(
            report["semantic_reflection"]["accepted_repair"]
        )

        self.assertEqual(
            report["plan_status"], "completed"
        )


    def test_early_stop_preserves_unused_budget(self):

        report = self.execute([

            "Solar energy helps reduce our overall dependence on fossil fuels.",

            self.assessment("preserved")
        ])

        self.assertEqual(
            report["budget"]["calls_attempted"], 2
        )

        self.assertEqual(
            report["budget"]["unused_calls"], 3
        )

        self.assertIsNone(
            report["semantic_recovery"]
        )


    def test_recovery_requires_permission(self):

        report = self.execute(

            [
                "Solar energy completely eliminates all dependence on fossil fuels worldwide.",

                self.assessment("material_regression")
            ],

            recovery=False
        )

        self.assertEqual(
            report["budget"]["calls_attempted"], 2
        )

        self.assertIsNone(
            report["semantic_recovery"]
        )

        self.assertFalse(
            report["semantic_reflection"]["accepted_repair"]
        )


    def test_failed_repairs_skip_semantic_calls(self):

        report = self.execute([

            "Solar energy.",

            "Solar energy reduces emissions."
        ])

        self.assertEqual(
            report["budget"]["calls_attempted"], 2
        )

        self.assertEqual(
            report["budget"]["semantic_calls"], 0
        )

        self.assertIsNone(
            report["semantic_recovery"]
        )


    def test_single_request_legacy_mode(self):

        report = self.execute(

            [
                "Solar energy helps reduce our overall dependence on fossil fuels."
            ],

            fallback=False,

            contextual=False,

            recovery=False
        )

        self.assertEqual(
            report["budget"]["calls_attempted"], 1
        )

        self.assertEqual(
            report["budget"]["max_external_calls"], 1
        )

        self.assertFalse(
            report["semantic_reflection"]["accepted_repair"]
        )


if __name__ == "__main__":

    unittest.main()

