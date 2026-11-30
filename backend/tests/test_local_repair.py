import unittest
import json

from app.hybrid import extract_constraints
from app.local_repair import (
    compact_json,
    strict_json,
    try_local_repair
)


class LocalRepairTests(unittest.TestCase):

    def test_remove_markdown_fence(self):

        constraints = extract_constraints(
            "Return valid JSON.", ""
        )

        original = '```json\n{"status":"online"}\n```'

        result = try_local_repair(
            original, constraints
        )

        self.assertIsNotNone(result)
        self.assertEqual(
            result["method"],
            "remove_json_code_fence"
        )

    def test_preserve_json_data(self):

        original = '{"message": "Hello world", "number": 42}'

        compact = compact_json(original)

        self.assertEqual(
            json.loads(original),
            json.loads(compact)
        )

    def test_preserve_string_whitespace(self):

        original = '{"message": "a   b"}'

        compact = compact_json(original)

        self.assertIn("a   b", compact)

    def test_preserve_escaped_quotes(self):

        original = json.dumps({
            "message": 'He said "hello".'
        })

        compact = compact_json(original)

        self.assertEqual(
            json.loads(compact),
            json.loads(original)
        )

    def test_zero_repair_tokens(self):

        constraints = extract_constraints(
            "Return valid JSON.", ""
        )

        result = try_local_repair(
            '```json\n{"ok":true}\n```',
            constraints
        )

        self.assertIsNotNone(result)
        self.assertEqual(result["total_tokens"], 0)

    def test_verified_compliance(self):

        constraints = extract_constraints(
            "Return valid JSON.", ""
        )

        result = try_local_repair(
            '```json\n{"ok":true}\n```',
            constraints
        )

        self.assertEqual(
            result["validation"]["compliance_score"],
            100
        )

    def test_invalid_json_not_repaired(self):

        constraints = extract_constraints(
            "Return valid JSON.", ""
        )

        result = try_local_repair(
            '{"broken":}',
            constraints
        )

        self.assertIsNone(result)

    def test_no_unsupported_word_repair(self):

        constraints = extract_constraints(
            "Use exactly 10 words.", ""
        )

        result = try_local_repair(
            "Only two",
            constraints
        )

        self.assertIsNone(result)

    def test_json_constant_rejected(self):

        self.assertFalse(
            strict_json('{"number":Infinity}')
        )

    def test_combined_constraints(self):

        constraints = extract_constraints(
            "Return valid JSON. Use under 12 characters.",
            ""
        )

        result = try_local_repair(
            '{"a":     1}',
            constraints
        )

        self.assertIsNotNone(result)
        self.assertEqual(result["output"], '{"a":1}')

    def test_impossible_repair_rejected(self):

        constraints = extract_constraints(
            "Return valid JSON. Use exactly 1 character.",
            ""
        )

        result = try_local_repair(
            '```json\n{"a":1}\n```',
            constraints
        )

        self.assertIsNone(result)


if __name__ == "__main__":
    unittest.main()
