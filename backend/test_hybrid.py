from app.hybrid import (
    extract_constraints,
    validate_output,
    detect_conflicts
)

def run_test(name, prompt, output, expected):
    constraints = extract_constraints(prompt, "")
    result = validate_output(output, constraints)

    assert result["compliance_score"] == expected, result

    print(
        "PASS:", name,
        "| Words:", result["word_count"],
        "| Compliance:", result["compliance_score"]
    )

run_test(
    "Word limit satisfied",
    "Write under 100 words.",
    " ".join(["hello"] * 90),
    100
)

run_test(
    "Word limit violated",
    "Write under 100 words.",
    " ".join(["hello"] * 105),
    0
)

run_test(
    "Exact word limit",
    "Write exactly 3 words.",
    "This works correctly",
    100
)

run_test(
    "Character limit",
    "Write at most 5 characters.",
    "Hello",
    100
)

run_test(
    "Valid JSON",
    "Return valid JSON.",
    '{"status": "ready"}',
    100
)

run_test(
    "Invalid JSON",
    "Return valid JSON.",
    '{"status":}',
    0
)

run_test(
    "Required word",
    'Must include "science".',
    "Science is interesting.",
    100
)

run_test(
    "Forbidden word",
    'Do not include "magic".',
    "This is magic.",
    0
)

constraints = extract_constraints(
    "Write exactly 50 words and at least 500 words.",
    ""
)

assert detect_conflicts(constraints)

print("PASS: Numerical instruction conflict")

result = validate_output(
    "Incomplete response",
    [],
    "FinishReason.MAX_TOKENS"
)

assert result["truncated"]

print("PASS: Truncation detection")

print("\nALL 10 HYBRID VALIDATION TESTS PASSED")
