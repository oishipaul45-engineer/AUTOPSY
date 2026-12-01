import unittest

from types import SimpleNamespace
from unittest.mock import Mock
from pydantic import ValidationError

from app.afa import Approval, MeteredModels


class AFAV3Tests(unittest.TestCase):

    def meter(self, limit):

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

    def test_default_fallback_disabled(self):
        self.assertFalse(Approval(approved=True).allow_fallback)

    def test_default_contextual_disabled(self):
        self.assertFalse(Approval(approved=True).allow_contextual)

    def test_fallback_permission(self):
        self.assertTrue(
            Approval(approved=True, allow_fallback=True).allow_fallback
        )

    def test_contextual_permission(self):
        self.assertTrue(
            Approval(approved=True, allow_contextual=True).allow_contextual
        )

    def test_combined_permissions(self):
        approval = Approval(
            approved=True,
            allow_fallback=True,
            allow_contextual=True
        )
        self.assertTrue(approval.allow_fallback)
        self.assertTrue(approval.allow_contextual)

    def test_reject_string_approval(self):
        with self.assertRaises(ValidationError):
            Approval(approved="true")

    def test_reject_string_fallback(self):
        with self.assertRaises(ValidationError):
            Approval(approved=True, allow_fallback="true")

    def test_reject_string_contextual(self):
        with self.assertRaises(ValidationError):
            Approval(approved=True, allow_contextual="true")

    def test_reject_extra_budget(self):
        with self.assertRaises(ValidationError):
            Approval(approved=True, budget=100)

    def test_single_request_budget(self):
        meter, provider, metrics = self.meter(1)
        meter.generate_content()
        with self.assertRaises(RuntimeError):
            meter.generate_content()
        self.assertEqual(provider.generate_content.call_count, 1)

    def test_two_request_budget(self):
        meter, provider, metrics = self.meter(2)
        for _ in range(2):
            meter.generate_content()
        with self.assertRaises(RuntimeError):
            meter.generate_content()
        self.assertEqual(provider.generate_content.call_count, 2)

    def test_three_request_budget(self):
        meter, provider, metrics = self.meter(3)
        for _ in range(3):
            meter.generate_content()
        with self.assertRaises(RuntimeError):
            meter.generate_content()
        self.assertEqual(provider.generate_content.call_count, 3)

    def test_attempt_counter(self):
        meter, provider, metrics = self.meter(3)
        meter.generate_content()
        meter.generate_content()
        self.assertEqual(metrics["calls_attempted"], 2)

    def test_input_token_accumulation(self):
        meter, provider, metrics = self.meter(3)
        meter.generate_content()
        meter.generate_content()
        self.assertEqual(metrics["input_tokens"], 200)

    def test_output_token_accumulation(self):
        meter, provider, metrics = self.meter(3)
        meter.generate_content()
        meter.generate_content()
        self.assertEqual(metrics["output_tokens"], 40)

    def test_total_token_accumulation(self):
        meter, provider, metrics = self.meter(3)
        for _ in range(3):
            meter.generate_content()
        self.assertEqual(metrics["total_tokens"], 360)

    def test_failed_request_counted(self):
        meter, provider, metrics = self.meter(3)
        provider.generate_content.side_effect = RuntimeError("Failure")
        with self.assertRaises(RuntimeError):
            meter.generate_content()
        self.assertEqual(metrics["calls_attempted"], 1)

    def test_failed_request_tokens_unknown(self):
        meter, provider, metrics = self.meter(3)
        provider.generate_content.side_effect = RuntimeError("Failure")
        with self.assertRaises(RuntimeError):
            meter.generate_content()
        self.assertIsNone(metrics["total_tokens"])

    def test_missing_usage_metadata(self):
        meter, provider, metrics = self.meter(3)
        provider.generate_content.return_value = (
            SimpleNamespace(usage_metadata=None)
        )
        meter.generate_content()
        self.assertIsNone(metrics["total_tokens"])

    def test_unknown_usage_remains_unknown(self):
        meter, provider, metrics = self.meter(3)

        response = provider.generate_content.return_value

        provider.generate_content.return_value = (
            SimpleNamespace(usage_metadata=None)
        )

        meter.generate_content()

        provider.generate_content.return_value = response

        meter.generate_content()

        self.assertIsNone(metrics["total_tokens"])

    def test_latency_nonnegative(self):
        meter, provider, metrics = self.meter(3)
        meter.generate_content()
        self.assertGreaterEqual(metrics["latency_ms"], 0)

    def test_budget_rejection_does_not_increment_attempts(self):
        meter, provider, metrics = self.meter(1)
        meter.generate_content()
        with self.assertRaises(RuntimeError):
            meter.generate_content()
        self.assertEqual(metrics["calls_attempted"], 1)

    def test_zero_budget_blocks_provider(self):
        meter, provider, metrics = self.meter(0)
        with self.assertRaises(RuntimeError):
            meter.generate_content()
        provider.generate_content.assert_not_called()


if __name__ == "__main__":
    unittest.main()
