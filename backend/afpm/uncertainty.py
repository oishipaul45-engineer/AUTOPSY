import re

EXPLICIT_RULES = {
    "incompatible_numeric_limits",
    "required_and_prohibited_phrase"
}


def vocabulary_coverage(prompt, bundle):

    try:
        vectorizer = dict(
            bundle["features"].transformer_list
        )["words"]

        tokenize = vectorizer.build_tokenizer()
        preprocess = vectorizer.build_preprocessor()

        tokens = tokenize(preprocess(prompt))

        if not tokens:
            return None

        vocabulary = vectorizer.vocabulary_

        known = sum(
            token in vocabulary
            for token in tokens
        )

        return {
            "total_terms": len(tokens),
            "known_terms": known,
            "unknown_terms": len(tokens) - known,
            "coverage_percent": round(
                known / len(tokens) * 100, 2
            ),
            "unfamiliar_terms": sorted({
                token for token in tokens
                if token not in vocabulary
            })[:20]
        }

    except (AttributeError, KeyError, TypeError):
        return None


def analyze_uncertainty(prompt, bundle, prediction):

    warnings = []
    coverage = vocabulary_coverage(prompt, bundle)

    near_threshold = []
    disagreements = []
    explicit_conflicts = []

    for risk in prediction["risks"]:

        distance = abs(
            risk["score"] - risk["threshold"]
        )

        risk["threshold_distance"] = round(distance, 4)

        risk["near_threshold"] = distance <= 0.1

        if risk["near_threshold"]:
            near_threshold.append(risk["label"])

        ml_flag = risk.get("ml_flagged", False)
        rule_flag = risk.get("rule_flagged", False)

        evidence = risk.get("evidence", [])

        explicit = any(
            item["rule"] in EXPLICIT_RULES
            for item in evidence
        )

        if explicit:

            state = "explicit_contradiction"

            explanation = (
                "A supported logical contradiction was detected. "
                "Confirm that the instructions apply to the same output."
            )

            explicit_conflicts.append(risk["label"])

        elif ml_flag and rule_flag:

            state = "corroborated_risk"

            explanation = (
                "Both detectors flagged this risk. "
                "Agreement is not independent validation."
            )

        elif ml_flag or rule_flag:

            state = "tentative_warning"

            explanation = (
                "Only one detector flagged this risk. "
                "Human review is recommended."
            )

        else:

            state = "no_detected_evidence"

            explanation = (
                "Neither detector flagged this risk. "
                "Undetected problems may still exist."
            )

        if ml_flag != rule_flag:
            disagreements.append(risk["label"])

        risk["evidence_state"] = state
        risk["evidence_explanation"] = explanation

    if coverage is None:

        warnings.append({
            "type": "coverage_unavailable",
            "message": (
                "Training vocabulary coverage could not be measured."
            )
        })

    elif coverage["coverage_percent"] < 60:

        warnings.append({
            "type": "low_vocabulary_coverage",
            "message": (
                "Several terms are unfamiliar to the training vocabulary. "
                "ML predictions may generalize poorly."
            )
        })

    if near_threshold:

        warnings.append({
            "type": "threshold_proximity",
            "message": (
                "Some ML scores are close to their classification thresholds."
            ),
            "labels": near_threshold
        })

    if disagreements:

        warnings.append({
            "type": "detector_disagreement",
            "message": (
                "ML and structural rule flags differ. "
                "Inspect the evidence before drawing conclusions."
            ),
            "labels": disagreements
        })

    if len(prompt.split()) < 5:

        warnings.append({
            "type": "short_prompt",
            "message": (
                "The prompt contains little text for structural analysis. "
                "Short prompts are not necessarily defective."
            )
        })

    if explicit_conflicts:
        status = "explicit_conflict_detected"

    elif warnings or any(
        r["flagged"] for r in prediction["risks"]
    ):
        status = "review_recommended"

    else:
        status = "no_review_trigger"

    return {
        "version": "uncertainty-v1",
        "status": status,
        "vocabulary_coverage": coverage,
        "near_threshold_labels": near_threshold,
        "detector_disagreement_labels": disagreements,
        "explicit_conflict_labels": explicit_conflicts,
        "warnings": warnings,
        "limitations": [
            "Coverage measures known vocabulary, not semantic familiarity.",
            "Coverage below 60 percent is an experimental heuristic.",
            "Threshold proximity is not calibrated uncertainty.",
            "Detector agreement does not establish correctness.",
            "No review trigger does not guarantee prompt success."
        ]
    }
