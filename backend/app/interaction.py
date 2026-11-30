import random
import statistics

from datetime import datetime, timezone
from time import perf_counter
from types import SimpleNamespace
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.replay import get_client, MODEL
from app.advanced import judge
from app.benchmark import generate
from app.research import RESEARCH_LOCK


router = APIRouter(prefix="/api/interaction")


class InteractionRequest(BaseModel):

    core_task: str = Field(
        min_length=3, max_length=6000
    )

    instruction_a: str = Field(
        min_length=3, max_length=3000
    )

    instruction_b: str = Field(
        min_length=3, max_length=3000
    )

    expected_result: str = Field(
        min_length=3, max_length=4000
    )

    trials: int = Field(
        default=2, ge=2, le=3
    )


def average(values):

    available = [
        value for value in values
        if value is not None
    ]

    return (
        round(statistics.mean(available), 4)
        if available else None
    )


def interaction_effect(s00, s10, s01, s11):

    return round(
        s11 - s10 - s01 + s00,
        4
    )


def create_groups(request):

    definitions = [
        ("S00", False, False),
        ("S10", True, False),
        ("S01", False, True),
        ("S11", True, True)
    ]

    groups = []

    for name, include_a, include_b in definitions:

        parts = [request.core_task.strip()]

        if include_a:
            parts.append(
                request.instruction_a.strip()
            )

        if include_b:
            parts.append(
                request.instruction_b.strip()
            )

        groups.append({
            "id": name,
            "type": "factorial_condition",
            "include_a": include_a,
            "include_b": include_b,
            "prompt": "\n\n".join(parts),
            "repeats": request.trials,
            "outputs": []
        })

    return groups


def summarize(group):

    outputs = group["outputs"]

    scores = [
        record["score"]
        for record in outputs
    ]

    group["statistics"] = {
        "completed_trials": len(outputs),
        "mean_score": average(scores),
        "mean_semantic_score": average([
            r["semantic_score"] for r in outputs
        ]),
        "mean_compliance": average([
            r["validation"]["compliance_score"]
            for r in outputs
        ]),
        "mean_total_tokens": average([
            r["total_tokens"] for r in outputs
        ]),
        "mean_latency": average([
            r["latency_seconds"] for r in outputs
        ]),
        "standard_deviation": (
            round(statistics.stdev(scores), 4)
            if len(scores) > 1 else None
        ),
        "truncated_responses": sum(
            r["validation"]["truncated"]
            for r in outputs
        )
    }


@router.post("/run")
def run_interaction(request: InteractionRequest):

    if (
        request.instruction_a.strip().casefold()
        ==
        request.instruction_b.strip().casefold()
    ):
        raise HTTPException(
            400,
            "Instructions A and B must be different."
        )

    if not RESEARCH_LOCK.acquire(blocking=False):

        raise HTTPException(
            409,
            "Another research experiment is running."
        )

    client = None
    started = perf_counter()

    try:

        client = get_client()

        groups = create_groups(request)

        seed = random.SystemRandom().randrange(2**32)
        rng = random.Random(seed)

        execution_order = []
        failures = []

        for trial in range(1, request.trials + 1):

            order = list(groups)
            rng.shuffle(order)

            for group in order:

                execution_order.append({
                    "condition": group["id"],
                    "trial": trial
                })

                print(
                    "INTERACTION",
                    group["id"],
                    "TRIAL",
                    trial,
                    flush=True
                )

                try:

                    result = generate(
                        client,
                        group["prompt"],
                        0.4,
                        512
                    )

                    group["outputs"].append({
                        "id": f"{group['id']}-{trial}",
                        "repeat": trial,
                        "experiment_id": group["id"],
                        **result
                    })

                except Exception as error:

                    failures.append({
                        "condition": group["id"],
                        "trial": trial,
                        "error_type": type(error).__name__,
                        "error_code": str(
                            getattr(error, "code", "unknown")
                        )
                    })

        if any(not g["outputs"] for g in groups):

            raise HTTPException(
                503,
                "At least one condition has no valid responses."
            )

        full_task = "\n\n".join([
            request.core_task,
            request.instruction_a,
            request.instruction_b
        ])

        print(
            "INTERACTION: BLIND EVALUATION",
            flush=True
        )

        judge(
            client,
            SimpleNamespace(
                prompt=full_task,
                expected_result=request.expected_result
            ),
            groups
        )

        for group in groups:
            summarize(group)

        means = {
            g["id"]: g["statistics"]["mean_score"]
            for g in groups
        }

        effect = interaction_effect(
            means["S00"],
            means["S10"],
            means["S01"],
            means["S11"]
        )

        paired = []

        for trial in range(1, request.trials + 1):

            matched = {}

            for group in groups:

                record = next(
                    (
                        r for r in group["outputs"]
                        if r["repeat"] == trial
                    ),
                    None
                )

                if record is not None:
                    matched[group["id"]] = record["score"]

            if len(matched) == 4:

                paired.append({
                    "trial": trial,
                    **matched,
                    "interaction_effect": interaction_effect(
                        matched["S00"],
                        matched["S10"],
                        matched["S01"],
                        matched["S11"]
                    )
                })

        paired_effects = [
            p["interaction_effect"]
            for p in paired
        ]

        semantic = {
            g["id"]:
                g["statistics"]["mean_semantic_score"]
            for g in groups
        }

        compliance = {
            g["id"]:
                g["statistics"]["mean_compliance"]
            for g in groups
        }

        semantic_effect = interaction_effect(
            semantic["S00"],
            semantic["S10"],
            semantic["S01"],
            semantic["S11"]
        )

        compliance_effect = (
            interaction_effect(
                compliance["S00"],
                compliance["S10"],
                compliance["S01"],
                compliance["S11"]
            )
            if all(
                v is not None
                for v in compliance.values()
            )
            else None
        )

        classification = (
            "negative_interaction"
            if effect < 0
            else "positive_interaction"
            if effect > 0
            else "no_observed_interaction"
        )

        all_records = [
            record
            for group in groups
            for record in group["outputs"]
        ]

        token_values = [
            record["total_tokens"]
            for record in all_records
        ]

        observed_tokens = (
            sum(token_values)
            if all(
                v is not None for v in token_values
            )
            else None
        )

        return {
            "id": str(uuid4()),
            "created_at": datetime.now(
                timezone.utc
            ).isoformat(),
            "protocol": "factorial-interaction-v1",
            "status": (
                "partial" if failures else "completed"
            ),
            "model": MODEL,
            "evaluation_model": MODEL,
            "core_task": request.core_task,
            "instruction_a": request.instruction_a,
            "instruction_b": request.instruction_b,
            "expected_result": request.expected_result,
            "trials_per_condition": request.trials,
            "randomization_seed": seed,
            "execution_order": execution_order,
            "groups": groups,
            "interaction": {
                "classification": classification,
                "effect": effect,
                "semantic_effect": semantic_effect,
                "compliance_effect": compliance_effect,
                "a_without_b": round(
                    means["S10"] - means["S00"], 4
                ),
                "a_with_b": round(
                    means["S11"] - means["S01"], 4
                ),
                "b_without_a": round(
                    means["S01"] - means["S00"], 4
                ),
                "b_with_a": round(
                    means["S11"] - means["S10"], 4
                ),
                "paired_mean": average(paired_effects),
                "paired_standard_deviation": (
                    round(
                        statistics.stdev(paired_effects),
                        4
                    )
                    if len(paired_effects) > 1 else None
                ),
                "complete_trial_blocks": len(paired)
            },
            "paired_trials": paired,
            "failures": failures,
            "metrics": {
                "generation_attempts": 4 * request.trials,
                "successful_generations": len(all_records),
                "evaluation_calls": 1,
                "observed_generation_tokens": observed_tokens,
                "elapsed_seconds": round(
                    perf_counter() - started, 4
                )
            },
            "limitations": [
                "Exploratory two-factor experiment.",
                "Every response is evaluated against the same full target task.",
                "Removed instructions may lower adherence by design.",
                "Interaction measures non-additivity on the chosen score scale.",
                "A negative interaction does not establish a logical contradiction.",
                "Bounded scores can introduce floor and ceiling effects.",
                "Two or three trials cannot establish statistical significance.",
                "Generation and primary evaluation use the same model.",
                "Instruction wording and order may affect outcomes.",
                "Token totals exclude evaluation and failed requests."
            ]
        }

    except HTTPException:
        raise

    except Exception as error:

        print(
            "INTERACTION FAILED:",
            type(error).__name__,
            flush=True
        )

        raise HTTPException(
            503,
            "Interaction experiment failed. Check backend logs."
        )

    finally:

        try:

            if client is not None:
                client.close()

        finally:

            RESEARCH_LOCK.release()
