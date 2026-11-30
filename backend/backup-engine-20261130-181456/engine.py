import re


def generate_mutations(prompt: str):
    fragments = re.findall(
        r"[^,;.!?\n]+[,;.!?]?",
        prompt
    )

    mutations = []

    for fragment in fragments:
        phrase = fragment.strip().rstrip(",;.!?")

        if not phrase:
            continue

        modified = prompt.replace(fragment, "", 1).strip()

        if len(modified) < 10:
            continue

        mutations.append({
            "type": "clause_removal",
            "fragment": phrase,
            "original_prompt": prompt,
            "modified_prompt": modified,
            "hypothesis": (
                "Test whether removing this clause changes "
                "performance against the expected result."
            ),
            "status": "untested"
        })

    candidates = [
        "very creative",
        "as soon as possible",
        "as much as possible",
        "professional",
        "interesting",
        "beautiful",
        "detailed",
        "modern",
        "simple",
        "unique",
        "advanced",
        "perfect",
        "best"
    ]

    for candidate in candidates:
        pattern = r"\b" + re.escape(candidate) + r"\b"
        match = re.search(pattern, prompt, re.IGNORECASE)

        if not match:
            continue

        modified = re.sub(
            pattern,
            "",
            prompt,
            count=1,
            flags=re.IGNORECASE
        )

        modified = re.sub(r" {2,}", " ", modified).strip()

        if len(modified) < 10:
            continue

        mutations.append({
            "type": "phrase_removal",
            "fragment": match.group(),
            "original_prompt": prompt,
            "modified_prompt": modified,
            "hypothesis": (
                "Test whether this potentially subjective "
                "instruction affects the output."
            ),
            "status": "untested"
        })

    unique = {}

    for mutation in mutations:
        unique[mutation["modified_prompt"]] = mutation

    return list(unique.values())[:8]
