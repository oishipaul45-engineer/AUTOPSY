import re
import math

from collections import Counter
from decimal import Decimal
from time import perf_counter
from difflib import SequenceMatcher


STOP_WORDS = set("""
a an the is are was were be been being
to of in on at by for from with as
and or but it its this that these those
they them their we our you your he she
his her which who whom what where when
there here do does did has have had
""".split())


NEGATIONS = {
    "not", "never", "no", "without",
    "cannot", "neither", "nor"
}


ABSOLUTE_TERMS = {
    "always", "never", "guaranteed",
    "completely", "entirely", "perfect",
    "impossible", "certainly", "all",
    "none", "flawless"
}


NUMBER_PATTERN = re.compile(
    r"(?<![\w.])[+-]?\d+(?:,\d{3})*"
    r"(?:\.\d+)?(?:\s*%)?(?!\w|\.\d)"
)


def tokenize(text):

    text = text.casefold()

    text = re.sub(
        r"n['\u2019]t\b", " not", text
    )

    return re.findall(
        r"\b[^\W\d_]+\b",
        text,
        flags=re.UNICODE
    )


def content_tokens(text):

    return [
        word for word in tokenize(text)
        if word not in STOP_WORDS
    ]


def cosine_similarity(first, second):

    a = Counter(first)
    b = Counter(second)

    if not a or not b:
        return 1.0 if a == b else 0.0

    numerator = sum(
        a[word] * b[word]
        for word in a.keys() & b.keys()
    )

    denominator = math.sqrt(
        sum(value * value for value in a.values())
        *
        sum(value * value for value in b.values())
    )

    return numerator / denominator


def information_retention(before, after):

    original = set(content_tokens(before))
    repaired = set(content_tokens(after))

    retained = original & repaired
    removed = original - repaired
    introduced = repaired - original

    return {
        "retention": (
            len(retained) / len(original)
            if original else 1.0
        ),
        "retained_terms": sorted(retained),
        "removed_terms": sorted(removed),
        "introduced_terms": sorted(introduced)
    }


def extract_numbers(text):

    result = []

    for match in NUMBER_PATTERN.finditer(text):

        raw = match.group().strip()

        percentage = raw.endswith("%")

        value = raw.rstrip("%").strip()
        value = value.replace(",", "")

        try:

            normalized = format(
                Decimal(value).normalize(),
                "f"
            )

            if percentage:
                normalized += "%"

            result.append(normalized)

        except Exception:

            continue

    return result


def numerical_consistency(before, after):

    original = Counter(
        extract_numbers(before)
    )

    repaired = Counter(
        extract_numbers(after)
    )

    removed = original - repaired
    introduced = repaired - original

    return {
        "original_numbers": list(
            original.elements()
        ),
        "repaired_numbers": list(
            repaired.elements()
        ),
        "removed_numbers": list(
            removed.elements()
        ),
        "introduced_numbers": list(
            introduced.elements()
        ),
        "changed": bool(
            removed or introduced
        )
    }


def detect_negation_change(before, after):

    first = Counter(
        word for word in tokenize(before)
        if word in NEGATIONS
    )

    second = Counter(
        word for word in tokenize(after)
        if word in NEGATIONS
    )

    return {
        "before": list(first.elements()),
        "after": list(second.elements()),
        "changed": first != second
    }


def detect_absolute_claims(before, after):

    original = set(tokenize(before))
    repaired = set(tokenize(after))

    return sorted(
        (repaired - original)
        & ABSOLUTE_TERMS
    )


def assess_preservation(before, after):

    started = perf_counter()

    first = content_tokens(before)
    second = content_tokens(after)

    lexical = cosine_similarity(
        first, second
    )

    sequence = SequenceMatcher(
        None,
        tokenize(before),
        tokenize(after),
        autojunk=True
    ).ratio()

    information = information_retention(
        before, after
    )

    numbers = numerical_consistency(
        before, after
    )

    negation = detect_negation_change(
        before, after
    )

    absolute = detect_absolute_claims(
        before, after
    )

    warnings = []

    if numbers["changed"]:

        warnings.append({
            "type": "numerical_change",
            "severity": "high",
            "message": (
                "Numeric expressions were added, "
                "removed or changed. Review against "
                "the original task."
            )
        })

    if negation["changed"]:

        warnings.append({
            "type": "negation_change",
            "severity": "high",
            "message": (
                "Negation markers changed. "
                "Possible meaning reversal."
            )
        })

    if absolute:

        warnings.append({
            "type": "absolute_claim_added",
            "severity": "medium",
            "message": (
                "New absolute wording requires review."
            ),
            "terms": absolute
        })

    if information["retention"] < 0.45:

        warnings.append({
            "type": "information_loss",
            "severity": "medium",
            "message": (
                "Low lexical retention. This may "
                "indicate information loss or paraphrasing."
            )
        })

    if lexical < 0.35:

        warnings.append({
            "type": "low_lexical_similarity",
            "severity": "medium",
            "message": (
                "Substantial vocabulary change detected."
            )
        })

    if before.strip() and not after.strip():

        warnings.append({
            "type": "empty_repair",
            "severity": "high",
            "message": "Repair removed the entire response."
        })

    if not before.strip() and not after.strip():

        warnings.append({
            "type": "empty_inputs",
            "severity": "medium",
            "message": "No meaningful content to compare."
        })

    score = 100 * (
        0.45 * lexical
        + 0.35 * information["retention"]
        + 0.20 * sequence
    )

    if any(
        w["severity"] == "high"
        for w in warnings
    ):

        risk = "high"

    elif warnings:

        risk = "review"

    else:

        risk = "low"

    return {
        "engine": "SPE-local-v1",
        "assessment_type": "heuristic",
        "lexical_preservation_index": round(score, 2),
        "risk": risk,
        "lexical_similarity": round(lexical, 4),
        "sequence_similarity": round(sequence, 4),
        "information": information,
        "numerical_consistency": numbers,
        "negation_analysis": negation,
        "introduced_absolute_terms": absolute,
        "warnings": warnings,
        "semantic_verdict": "not_established",
        "metrics": {
            "external_calls": 0,
            "total_tokens": 0,
            "elapsed_seconds": round(
                perf_counter() - started, 6
            )
        },
        "limitations": [
            "Lexical overlap is not semantic equivalence.",
            "Valid paraphrases may receive low similarity.",
            "Unchanged numbers can refer to different facts.",
            "Negation changes require contextual review.",
            "Requested corrections can legitimately alter meaning.",
            "Unsupported claims cannot be reliably identified locally.",
            "Thresholds and weights are provisional and uncalibrated."
        ]
    }
