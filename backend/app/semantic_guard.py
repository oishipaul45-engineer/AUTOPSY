from time import perf_counter

from app.repair import verified
from app.repair_adaptive import run_adaptive
from app.semantic_preservation import assess_preservation
from app.semantic_evaluator import evaluate_semantics


def decide_recommendation(
    mechanical_pass,
    local_risk,
    contextual_verdict=None,
    trusted_local_transform=False
):

    if not mechanical_pass:

        return {
            "decision": "reject",
            "reason": "Mechanical verification failed."
        }

    if contextual_verdict == "material_regression":

        return {
            "decision": "reject",
            "reason": "Material semantic regression reported."
        }

    if local_risk == "high":

        return {
            "decision": "review",
            "reason": "High-risk local semantic changes detected."
        }

    if contextual_verdict == "uncertain":

        return {
            "decision": "review",
            "reason": "Semantic preservation remains uncertain."
        }

    if contextual_verdict == "minor_drift":

        return {
            "decision": "recommend_with_warning",
            "reason": "Minor semantic drift reported."
        }

    if contextual_verdict == "preserved":

        return {
            "decision": (
                "recommend_with_warning"
                if local_risk == "review"
                else "recommend"
            ),
            "reason": (
                "Model-assisted assessment reports preservation."
            )
        }

    if trusted_local_transform and local_risk == "low":

        return {
            "decision": "recommend_local",
            "reason": (
                "Supported mechanical transformation verified. "
                "External factual accuracy is not established."
            )
        }

    return {
        "decision": "review",
        "reason": "Contextual semantic preservation is unverified."
    }


def run_guarded_repair(
    request,
    allow_repair_cloud=False,
    allow_semantic_cloud=False
):

    started = perf_counter()

    repair = run_adaptive(
        request,
        allow_cloud=allow_repair_cloud
    )

    original = repair["original"]
    candidate = repair["selected"]

    before = original["output"]
    after = candidate["output"]

    mechanical_pass = verified(
        candidate["validation"]
    )

    local = assess_preservation(
        before,
        after
    )

    contextual = None

    verdict = None

    trusted_local = (
        repair["status"] == "verified_repair"
        and repair["selected_strategy"] == "local"
        and candidate.get("method") in {
            "remove_json_code_fence",
            "compact_json_whitespace"
        }
    )

    if (
        repair["status"] == "verified_repair"
        and mechanical_pass
        and allow_semantic_cloud
        and not trusted_local
    ):

        contextual = evaluate_semantics(
            request.prompt
            + "\nSuccess criteria:\n"
            + request.expected_result,
            before,
            after,
            allow_cloud=True
        )

        if contextual["status"] == "evaluated":

            verdict = contextual[
                "contextual_assessment"
            ]["verdict"]

    if repair["status"] == "already_compliant":

        recommendation = {
            "decision": "keep_original",
            "reason": "Original response already complies."
        }

    elif repair["status"] != "verified_repair":

        recommendation = {
            "decision": "no_verified_repair",
            "reason": repair["status"]
        }

    else:

        recommendation = decide_recommendation(
            mechanical_pass,
            local["risk"],
            verdict,
            trusted_local
        )

    accepted = recommendation["decision"] in {
        "recommend",
        "recommend_with_warning",
        "recommend_local"
    }

    semantic_metrics = (
        contextual["metrics"]
        if contextual is not None
        else {
            "external_calls": 0,
            "observed_tokens": 0
        }
    )

    repair_metrics = repair["metrics"]

    repair_tokens = repair_metrics[
        "observed_repair_tokens"
    ]

    semantic_tokens = semantic_metrics[
        "observed_tokens"
    ]

    complete_accounting = (
        repair_metrics["complete_token_accounting"]
        and repair_tokens is not None
        and semantic_tokens is not None
    )

    return {
        "engine": "ACRE-Semantic-Guard-v1",

        "repair": repair,

        "local_semantic_assessment": local,

        "contextual_semantic_assessment": contextual,

        "mechanical_pass": mechanical_pass,

        "recommendation": recommendation,

        "accepted_repair": accepted,

        "recommended_output": (
            after if accepted else before
        ),

        "candidate_output": after,

        "metrics": {
            "repair_calls": repair_metrics[
                "repair_calls"
            ],

            "semantic_calls": semantic_metrics[
                "external_calls"
            ],

            "observed_total_tokens": (
                repair_tokens + semantic_tokens
                if repair_tokens is not None
                and semantic_tokens is not None
                else None
            ),

            "complete_token_accounting":
                complete_accounting,

            "elapsed_seconds": round(
                perf_counter() - started, 3
            )
        },

        "limitations": [
            "Mechanical verification covers extracted constraints.",
            "Semantic assessment is not independent factual proof.",
            "Local risk indicators can miss meaning changes.",
            "Rejected or unverified repairs retain the original response.",
            "Retaining the original does not guarantee its compliance."
        ]
    }
