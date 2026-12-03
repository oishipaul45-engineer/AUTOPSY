import unittest

from types import SimpleNamespace
from unittest.mock import Mock

from app.afa import MeteredModels


class AFAResourceAccountingTests(unittest.TestCase):

    def meter(self, limit=5):

        provider = Mock()

        provider.generate_content.return_value = (
            SimpleNamespace(
                usage_metadata=SimpleNamespace(
                    prompt_token_count=100,
                    candidates_token_count=20,
                    total_token_count=120
                )
            )
        )

        metrics = {
            "max_external_calls": limit,
            "calls_attempted": 0,
            "input_tokens": 0,
            "output_tokens": 0,
            "total_tokens": 0,
            "latency_ms": 0
        }

        return MeteredModels(provider, metrics), provider, metrics

    def test_five_request_hard_limit(self):

        meter, provider, metrics = self.meter()

        for _ in range(5):
            meter.generate_content()

        with self.assertRaises(RuntimeError):
            meter.generate_content()

        self.assertEqual(provider.generate_content.call_count, 5)
        self.assertEqual(metrics["calls_attempted"], 5)

    def test_five_stage_token_accumulation(self):

        meter, _, metrics = self.meter()

        for _ in range(5):
            meter.generate_content()

        self.assertEqual(metrics["total_tokens"], 600)

    def test_unused_recovery_budget(self):

        meter, _, metrics = self.meter()

        meter.generate_content()
        meter.generate_content()

        self.assertEqual(
            metrics["max_external_calls"]
            - metrics["calls_attempted"],
            3
        )

    def test_provider_failure_preserves_attempt_count(self):

        meter, provider, metrics = self.meter()

        meter.generate_content()
        meter.generate_content()

        provider.generate_content.side_effect = (
            RuntimeError("Recovery provider failure")
        )

        with self.assertRaises(RuntimeError):
            meter.generate_content()

        self.assertEqual(metrics["calls_attempted"], 3)
        self.assertIsNone(metrics["total_tokens"])

    def test_partial_usage_metadata_accounting(self):

        meter, provider, metrics = self.meter()

        provider.generate_content.return_value = (
            SimpleNamespace(
                usage_metadata=SimpleNamespace(
                    prompt_token_count=100,
                    candidates_token_count=20,
                    total_token_count=None
                )
            )
        )

        meter.generate_content()

        self.assertEqual(metrics["input_tokens"], 100)
        self.assertEqual(metrics["output_tokens"], 20)
        self.assertIsNone(metrics["total_tokens"])

    def test_budget_rejection_preserves_known_token_usage(self):

        meter, _, metrics = self.meter(2)

        meter.generate_content()
        meter.generate_content()

        with self.assertRaises(RuntimeError):
            meter.generate_content()

        self.assertEqual(metrics["total_tokens"], 240)
        self.assertEqual(metrics["calls_attempted"], 2)


if __name__ == "__main__":
    unittest.main()
