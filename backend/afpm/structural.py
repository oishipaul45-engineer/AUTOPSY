import re

from app.hybrid import extract_constraints, detect_conflicts


def analyze_structure(prompt):

    text = prompt.strip()
    evidence = []

    def flag(label, rule, explanation, fragment=""):
        evidence.append({
            "label": label,
            "rule": rule,
            "explanation": explanation,
            "fragment": fragment
        })

    constraints = extract_constraints(text, "")

    for conflict in detect_conflicts(constraints):

        flag(
            "conflicting_instructions",
            "incompatible_numeric_limits",
            conflict["message"],
            " / ".join(conflict["instructions"])
        )

    required = {
        c["target"].casefold()
        for c in constraints
        if c["type"] == "required_phrase"
    }

    prohibited = {
        c["target"].casefold()
        for c in constraints
        if c["type"] == "prohibited_phrase"
    }

    for phrase in sorted(required & prohibited):

        flag(
            "conflicting_instructions",
            "required_and_prohibited_phrase",
            "The same phrase is both required and prohibited.",
            phrase
        )

    reference = re.search(
        r"\b(?:the complete code|the previous code|"
        r"the above code|the attached file|"
        r"the previous response|this error|"
        r"that error|this image|the above text)\b",
        text,
        re.I
    )

    if (
        reference
        and len(text.split()) <= 20
        and ":" not in text
        and "```" not in text
    ):

        flag(
            "missing_context",
            "possible_unresolved_reference",
            "A referenced object is not supplied in this standalone prompt.",
            reference.group(0)
        )

    vague = re.fullmatch(
        r"(?:please\s+)?(?:make|improve|fix|change)"
        r"\s+(?:it|this|that|the design)"
        r"(?:\s+(?:better|perfect|nice|professional))?"
        r"[.!?]?",
        text,
        re.I
    )

    if vague:

        flag(
            "ambiguous_requirements",
            "unspecified_improvement_criteria",
            "The requested change does not define a measurable outcome.",
            vague.group(0)
        )

    sentences = [
        re.sub(r"\s+", " ", s.strip()).casefold()
        for s in re.split(r"[.!?\n]+", text)
        if len(s.strip().split()) >= 3
    ]

    repeated = {
        sentence
        for sentence in sentences
        if sentences.count(sentence) > 1
    }

    for sentence in sorted(repeated):

        flag(
            "redundant_instructions",
            "repeated_sentence",
            "An identical instruction appears multiple times.",
            sentence
        )

    return {
        "version": "structural-v2",
        "scope": "standalone_prompt",
        "evidence": evidence,
        "rule_flags": sorted({
            item["label"] for item in evidence
        }),
        "limitations": [
            "Reference detection is heuristic.",
            "Previous messages and attachments are not inspected.",
            "Numeric conflict detection assumes shared instruction scope.",
            "Absence of a rule flag does not establish prompt correctness."
        ]
    }
