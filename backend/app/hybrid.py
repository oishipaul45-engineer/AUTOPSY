import json
import re

VERSION = "hybrid-v1"

LIMIT_PATTERN = re.compile(
    r"\b(no more than|no fewer than|at most|at least|"
    r"fewer than|less than|more than|under|over|"
    r"exactly|maximum(?: of)?|minimum(?: of)?|"
    r"not exceed)\s+(\d+)\s+(words?|characters?)\b",
    re.IGNORECASE
)

def extract_constraints(original, expected):
    constraints = []
    seen = set()

    for source, text in [
        ("original_prompt", original),
        ("expected_result", expected)
    ]:
        for match in LIMIT_PATTERN.finditer(text):
            operator = match.group(1).lower()
            value = int(match.group(2))
            unit = match.group(3).lower().rstrip("s")

            if operator in (
                "under", "fewer than", "less than"
            ):
                op = "<"
            elif operator in (
                "over", "more than"
            ):
                op = ">"
            elif operator in (
                "at least", "no fewer than",
                "minimum", "minimum of"
            ):
                op = ">="
            elif operator == "exactly":
                op = "=="
            else:
                op = "<="

            key = (unit, op, value)

            if key not in seen:
                seen.add(key)
                constraints.append({
                    "type": unit,
                    "operator": op,
                    "target": value,
                    "instruction": match.group(0),
                    "source": source
                })

        if re.search(
            r"\b(?:return|output|respond with|provide)\s+"
            r"(?:only\s+)?(?:valid\s+)?(?:raw\s+)?JSON\b",
            text,
            re.I
        ):
            if ("json",) not in seen:
                seen.add(("json",))
                constraints.append({
                    "type": "json",
                    "instruction": "Valid JSON",
                    "source": source
                })

        for match in re.finditer(
            r'\b(?:must include|include the (?:word|phrase))'
            r'\s+["\']([^"\']+)["\']',
            text,
            re.I
        ):
            target = match.group(1)
            key = ("required_phrase", target.casefold())

            if key not in seen:
                seen.add(key)
                constraints.append({
                    "type": "required_phrase",
                    "target": target,
                    "instruction": match.group(0),
                    "source": source
                })

        for match in re.finditer(
            r'\b(?:must not include|do not include|never use)'
            r'\s+(?:the word\s+)?["\']([^"\']+)["\']',
            text,
            re.I
        ):
            target = match.group(1)
            key = ("prohibited_phrase", target.casefold())

            if key not in seen:
                seen.add(key)
                constraints.append({
                    "type": "prohibited_phrase",
                    "target": target,
                    "instruction": match.group(0),
                    "source": source
                })

    return constraints


def compare(actual, operator, target):
    return {
        "<": actual < target,
        "<=": actual <= target,
        ">": actual > target,
        ">=": actual >= target,
        "==": actual == target
    }[operator]


def detect_conflicts(constraints):
    conflicts = []

    for unit in ("word", "character"):
        relevant = [
            c for c in constraints
            if c["type"] == unit
        ]

        lower = 0
        upper = float("inf")

        for item in relevant:
            n = item["target"]
            op = item["operator"]

            if op == ">":
                lower = max(lower, n + 1)
            elif op == ">=":
                lower = max(lower, n)
            elif op == "<":
                upper = min(upper, n - 1)
            elif op == "<=":
                upper = min(upper, n)
            elif op == "==":
                lower = max(lower, n)
                upper = min(upper, n)

        if lower > upper:
            conflicts.append({
                "type": unit,
                "message": (
                    f"Incompatible {unit} limits: "
                    f"minimum {lower}, maximum {upper}."
                ),
                "instructions": [
                    c["instruction"] for c in relevant
                ]
            })

    return conflicts


def reject_constant(value):
    raise ValueError(f"Invalid JSON constant: {value}")


def validate_output(output, constraints, finish_reason=""):
    word_count = len(output.split())
    character_count = len(output)

    checks = []
    conflicts = detect_conflicts(constraints)

    conflict_units = {
        item["type"] for item in conflicts
    }

    for constraint in constraints:
        kind = constraint["type"]
        passed = False
        actual = None
        applicable = kind not in conflict_units

        if kind == "word":
            actual = word_count
            passed = compare(
                actual,
                constraint["operator"],
                constraint["target"]
            )

        elif kind == "character":
            actual = character_count
            passed = compare(
                actual,
                constraint["operator"],
                constraint["target"]
            )

        elif kind == "json":
            try:
                json.loads(
                    output.strip(),
                    parse_constant=reject_constant
                )
                actual = "Valid JSON"
                passed = True
            except ValueError:
                actual = "Invalid JSON"

        elif kind in (
            "required_phrase", "prohibited_phrase"
        ):
            pattern = (
                r"(?<!\w)"
                + re.escape(constraint["target"])
                + r"(?!\w)"
            )

            present = bool(
                re.search(pattern, output, re.I)
            )

            actual = "Present" if present else "Absent"

            passed = (
                present if kind == "required_phrase"
                else not present
            )

        checks.append({
            **constraint,
            "actual": actual,
            "passed": passed if applicable else None,
            "applicable": applicable
        })

    scored_checks = [
        c for c in checks if c["applicable"]
    ]

    compliance = (
        round(
            100 * sum(
                c["passed"] for c in scored_checks
            ) / len(scored_checks),
            2
        )
        if scored_checks else None
    )

    return {
        "version": VERSION,
        "word_count": word_count,
        "character_count": character_count,
        "word_count_method": "whitespace-separated",
        "character_count_method": "Unicode code points",
        "finish_reason": finish_reason,
        "truncated": "MAX_TOKENS" in finish_reason.upper(),
        "checks": checks,
        "conflicts": conflicts,
        "compliance_score": compliance,
        "passed_checks": sum(
            c["passed"] for c in scored_checks
        ),
        "total_checks": len(scored_checks)
    }


def hybrid_score(evaluation, validation):
    ai_score = sum(
        evaluation[k]
        for k in (
            "relevance", "clarity",
            "completeness", "adherence"
        )
    ) / 4

    semantic_score = sum(
        evaluation[k]
        for k in (
            "relevance", "clarity", "completeness"
        )
    ) / 3

    compliance = validation["compliance_score"]

    if compliance is None:
        score = ai_score
        method = "AI rubric; no applicable deterministic checks"
    else:
        score = (
            0.75 * semantic_score
            + 0.25 * compliance
        )

        method = "75% semantic + 25% deterministic"

    return {
        "ai_score": round(ai_score, 2),
        "semantic_score": round(semantic_score, 2),
        "hybrid_score": round(score, 2),
        "scoring_method": method
    }
