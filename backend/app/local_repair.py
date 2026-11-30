import json
import re

from time import perf_counter
from app.hybrid import validate_output


def strict_json(text):

    def reject_constant(value):
        raise ValueError("Invalid JSON constant")

    try:
        json.loads(
            text,
            parse_constant=reject_constant
        )
        return True

    except (ValueError, RecursionError):
        return False


def compact_json(text):

    result = []
    in_string = False
    escaped = False

    for char in text:

        if in_string:

            result.append(char)

            if escaped:
                escaped = False

            elif char == "\\":
                escaped = True

            elif char == '"':
                in_string = False

        elif char == '"':

            in_string = True
            result.append(char)

        elif char not in " \t\r\n":

            result.append(char)

    return "".join(result)


def local_candidates(output, constraints):

    json_required = any(
        c["type"] == "json"
        for c in constraints
    )

    if not json_required:
        return []

    candidates = []
    raw = output.strip()

    match = re.fullmatch(
        r"```(?:json)?[ \t]*\r?\n"
        r"(.*?)\r?\n```",
        raw,
        re.I | re.S
    )

    if match:

        raw = match.group(1).strip()

        if strict_json(raw):

            candidates.append((
                "remove_json_code_fence",
                raw
            ))

    if strict_json(raw):

        compact = compact_json(raw)

        if compact != raw and strict_json(compact):

            candidates.append((
                "compact_json_whitespace",
                compact
            ))

    return candidates


def try_local_repair(output, constraints):

    started = perf_counter()

    for method, candidate in local_candidates(
        output, constraints
    ):

        if candidate == output:
            continue

        validation = validate_output(
            candidate,
            constraints
        )

        passed = (
            validation["total_checks"] > 0
            and not validation["conflicts"]
            and not validation["truncated"]
            and all(
                check["applicable"]
                and check["passed"] is True
                for check in validation["checks"]
            )
        )

        if passed:

            return {
                "id": "LOCAL-REPAIR",
                "attempt": 0,
                "output": candidate,
                "method": method,
                "repair_source": "local",
                "finish_reason": "",
                "input_tokens": 0,
                "output_tokens": 0,
                "total_tokens": 0,
                "duplicate": False,
                "latency_seconds": round(
                    perf_counter() - started, 6
                ),
                "validation": validation
            }

    return None
