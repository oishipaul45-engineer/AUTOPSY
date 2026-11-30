from app.evaluator_agreement import compare_evaluators
import random
import statistics
from time import perf_counter
from datetime import datetime, timezone
from threading import Lock
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.replay import get_client, MODEL
from app.advanced import judge

router = APIRouter(prefix="/api/research")
RESEARCH_LOCK = Lock()


class ResearchRequest(BaseModel):
    prompt: str = Field(min_length=3, max_length=12000)
    optimized_prompt: str = Field(min_length=3, max_length=12000)
    expected_result: str = Field(min_length=3, max_length=6000)
    trials: int = Field(default=3, ge=2, le=5)
    independent_evaluation: bool = False


def mean_available(values):
    values = [v for v in values if v is not None]
    return round(statistics.mean(values), 2) if values else None


def summarize(group):
    records = group["outputs"]

    scores = [r["score"] for r in records]

    group["statistics"] = {
        "completed_trials": len(records),
        "mean": round(statistics.mean(scores), 2),
        "median": round(statistics.median(scores), 2),
        "standard_deviation": (
            round(statistics.stdev(scores), 2)
            if len(scores) > 1 else None
        ),
        "minimum": min(scores),
        "maximum": max(scores),
        "mean_latency": mean_available([
            r["latency_seconds"] for r in records
        ]),
        "mean_input_tokens": mean_available([
            r["input_tokens"] for r in records
        ]),
        "mean_output_tokens": mean_available([
            r["output_tokens"] for r in records
        ]),
        "mean_compliance_score": mean_available([
            r.get("validation", {}).get("compliance_score")
            for r in records
        ])
    }


@router.post("/run")
def run_research(request: ResearchRequest):

    if request.prompt.strip() == request.optimized_prompt.strip():
        raise HTTPException(
            400, "The two prompts must be different."
        )

    if not RESEARCH_LOCK.acquire(blocking=False):
        raise HTTPException(
            409, "A research experiment is already running."
        )

    client = None
    started = perf_counter()

    try:
        client = get_client()

        groups = [
            {
                "id": "CONTROL",
                "type": "control",
                "prompt": request.prompt,
                "repeats": request.trials,
                "outputs": []
            },
            {
                "id": "EXPERIMENTAL",
                "type": "experimental",
                "prompt": request.optimized_prompt,
                "repeats": request.trials,
                "outputs": []
            }
        ]

        failures = []
        execution_order = []
        seed = random.SystemRandom().randrange(2**32)
        rng = random.Random(seed)

        for trial in range(1, request.trials + 1):

            order = list(groups)
            rng.shuffle(order)

            for group in order:

                execution_order.append({
                    "group": group["id"],
                    "trial": trial
                })

                trial_started = perf_counter()

                print(
                    f"RESEARCH {group['id']} / TRIAL {trial}",
                    flush=True
                )

                try:
                    response = client.models.generate_content(
                        model=MODEL,
                        contents=group["prompt"],
                        config={
                            "temperature": 0.4,
                            "max_output_tokens": 512
                        }
                    )

                    latency = round(
                        perf_counter() - trial_started, 3
                    )

                    output = (response.text or "").strip()

                    if not output:
                        raise RuntimeError("Empty response")

                    usage = getattr(
                        response, "usage_metadata", None
                    )

                    candidates = (
                        getattr(response, "candidates", None)
                        or []
                    )

                    reason = (
                        str(candidates[0].finish_reason)
                        if candidates else ""
                    )

                    group["outputs"].append({
                        "id": f"{group['id']}-{trial}",
                        "experiment_id": group["id"],
                        "repeat": trial,
                        "output": output,
                        "finish_reason": reason,
                        "latency_seconds": latency,
                        "input_tokens": getattr(
                            usage, "prompt_token_count", None
                        ),
                        "output_tokens": getattr(
                            usage, "candidates_token_count", None
                        ),
                        "total_tokens": getattr(
                            usage, "total_token_count", None
                        )
                    })

                except Exception as error:

                    failures.append({
                        "group": group["id"],
                        "trial": trial,
                        "error_code": str(
                            getattr(error, "code", "unknown")
                        ),
                        "error_type": type(error).__name__
                    })

        if any(not g["outputs"] for g in groups):
            raise HTTPException(
                503,
                "Insufficient successful trials in one group."
            )

        print("RESEARCH: evaluating responses", flush=True)

        judge(client, request, groups)

        agreement = None

        if request.independent_evaluation:

            agreement = compare_evaluators(
                request.prompt,
                request.expected_result,
                groups
            )

        for group in groups:
            summarize(group)

        control = groups[0]["statistics"]
        experimental = groups[1]["statistics"]

        delta = round(
            experimental["mean"] - control["mean"], 2
        )

        baseline_by_trial = {
            r["repeat"]: r["score"]
            for r in groups[0]["outputs"]
        }

        experimental_by_trial = {
            r["repeat"]: r["score"]
            for r in groups[1]["outputs"]
        }

        pairs = []

        for trial in sorted(
            baseline_by_trial.keys() &
            experimental_by_trial.keys()
        ):
            a = baseline_by_trial[trial]
            b = experimental_by_trial[trial]

            pairs.append({
                "trial": trial,
                "control": a,
                "experimental": b,
                "difference": round(b - a, 2)
            })

        completed = sum(
            len(g["outputs"]) for g in groups
        )

        return {
            "id": str(uuid4()),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "status": "completed" if not failures else "partial",
            "model": MODEL,
            "evaluation_model": MODEL,
            "temperature": 0.4,
            "max_output_tokens": 512,
            "requested_trials_per_group": request.trials,
            "successful_generations": completed,
            "generation_attempts": request.trials * 2,
            "evaluation_calls": 1 + (
                agreement["attempted"] if agreement else 0
            ),
            "evaluator_agreement": agreement,
            "randomization_seed": seed,
            "execution_order": execution_order,
            "expected_result": request.expected_result,
            "groups": groups,
            "paired_trials": pairs,
            "comparison": {
                "mean_score_difference": delta,
                "paired_mean_difference": mean_available([
                    p["difference"] for p in pairs
                ]),
                "experimental_wins": sum(
                    p["difference"] > 0 for p in pairs
                ),
                "control_wins": sum(
                    p["difference"] < 0 for p in pairs
                ),
                "ties": sum(
                    p["difference"] == 0 for p in pairs
                )
            },
            "failures": failures,
            "elapsed_seconds": round(
                perf_counter() - started, 2
            ),
            "limitations": [
                "Small exploratory sample.",
                "Generation and evaluation use the same model.",
                "Evaluation scores are AI-assisted estimates.",
                "Differences are descriptive, not proof of statistical significance.",
                "Failed trials may introduce selection bias.",
                "Randomized execution order does not control all provider-side variation."
            ]
        }

    except HTTPException:
        raise

    except Exception as error:
        print(
            "Research failed:", type(error).__name__,
            flush=True
        )

        raise HTTPException(
            503, "Research evaluation failed. Check backend logs."
        )

    finally:
        try:
            if client is not None:
                client.close()
        finally:
            RESEARCH_LOCK.release()
