import random

from datetime import datetime, timezone
from time import perf_counter
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.replay import get_client, MODEL
from app.benchmark import generate
from app.repair import (
    RepairRequest,
    run_repair,
    verified
)
from app.hybrid import (
    extract_constraints,
    validate_output
)
from app.research import RESEARCH_LOCK
from app.validation_cases import CASES


router = APIRouter(prefix="/api/validation")


class ValidationRequest(BaseModel):

    categories: int = Field(
        default=6, ge=1, le=6
    )

    trials: int = Field(
        default=1, ge=1, le=2
    )

    max_attempts: int = Field(
        default=1, ge=1, le=2
    )

    compare_regeneration: bool = True


def rate(count, total):

    return (
        round(100 * count / total, 3)
        if total else None
    )


def token_sum(values):

    return (
        sum(values)
        if all(v is not None for v in values)
        else None
    )


def summarize(rows):

    completed = [
        r for r in rows
        if r.get("original") is not None
    ]

    failed = [
        r for r in completed
        if not r["baseline_pass"]
    ]

    recovered = [
        r for r in failed
        if r["final_pass"]
    ]

    regeneration_rows = [
        r for r in failed
        if r.get("regeneration_attempted")
    ]

    regeneration_passes = sum(
        r.get("regeneration_pass") is True
        for r in regeneration_rows
    )

    matched = [
        r for r in regeneration_rows
        if r.get("regeneration") is not None
        and r.get("repair") is not None
    ]

    baseline_passes = sum(
        r["baseline_pass"]
        for r in completed
    )

    final_passes = sum(
        r["final_pass"]
        for r in completed
    )

    local_recoveries = sum(
        r.get("repair_source") == "local"
        and r["final_pass"]
        for r in failed
    )

    return {
        "planned": len(rows),
        "completed": len(completed),
        "generation_failures": len(rows) - len(completed),
        "baseline_passes": baseline_passes,
        "final_passes": final_passes,
        "baseline_pass_rate": rate(
            baseline_passes, len(completed)
        ),
        "final_pass_rate": rate(
            final_passes, len(completed)
        ),
        "initial_failures": len(failed),
        "recovered": len(recovered),
        "recovery_rate": rate(
            len(recovered), len(failed)
        ),
        "local_recoveries": local_recoveries,
        "repair_api_calls": sum(
            r.get("repair_calls", 0)
            for r in rows
        ),
        "regeneration_attempts": len(
            regeneration_rows
        ),
        "regeneration_passes": regeneration_passes,
        "regeneration_recovery_rate": rate(
            regeneration_passes,
            len(regeneration_rows)
        ),
        "matched_comparisons": len(matched),
        "matched_repair_passes": sum(
            r["final_pass"] for r in matched
        ),
        "matched_regeneration_passes": sum(
            r["regeneration_pass"] for r in matched
        ),
        "observed_baseline_tokens": token_sum([
            r["original"]["total_tokens"]
            for r in completed
        ]),
        "observed_repair_tokens": token_sum([
            r.get("repair_tokens")
            for r in failed
        ]),
        "observed_regeneration_tokens": token_sum([
            r["regeneration"]["total_tokens"]
            if r.get("regeneration") else None
            for r in regeneration_rows
        ])
    }


@router.get("/cases")
def list_cases():

    return {
        "version": "validation-cases-v1",
        "cases": CASES
    }


@router.post("/run")
def run_validation(request: ValidationRequest):

    if not RESEARCH_LOCK.acquire(blocking=False):

        raise HTTPException(
            409,
            "Another research experiment is running."
        )

    started = perf_counter()
    client = None

    try:

        client = get_client()

        categories = list(dict.fromkeys(
            case["category"] for case in CASES
        ))

        selected_categories = categories[
            :request.categories
        ]

        cases = [
            case for case in CASES
            if case["category"] in selected_categories
        ]

        seed = random.SystemRandom().randrange(2**32)
        rng = random.Random(seed)

        schedule = [
            (case, trial)
            for case in cases
            for trial in range(1, request.trials + 1)
        ]

        rng.shuffle(schedule)

        rows = []

        for case, trial in schedule:

            print(
                "VALIDATION:",
                case["id"],
                "TRIAL:",
                trial,
                flush=True
            )

            case_started = perf_counter()

            row = {
                "id": f"{case['id']}-{trial}",
                "case_id": case["id"],
                "category": case["category"],
                "trial": trial,
                "prompt": case["prompt"],
                "expected": case["expected"],
                "original": None,
                "selected": None,
                "repair": None,
                "regeneration": None,
                "baseline_pass": False,
                "final_pass": False,
                "regeneration_pass": None,
                "regeneration_attempted": False,
                "repair_source": "none",
                "repair_tokens": 0,
                "repair_calls": 0,
                "errors": []
            }

            rows.append(row)

            constraints = extract_constraints(
                case["prompt"],
                case["expected"]
            )

            row["constraints"] = constraints

            try:

                original = generate(
                    client,
                    case["prompt"],
                    0.4,
                    2048
                )

                original["validation"] = validate_output(
                    original["output"],
                    constraints,
                    original["finish_reason"]
                )

                row["original"] = original
                row["selected"] = original

                row["baseline_pass"] = verified(
                    original["validation"]
                )

                row["final_pass"] = row["baseline_pass"]

            except Exception as error:

                row["errors"].append({
                    "stage": "generation",
                    "type": type(error).__name__
                })

                row["elapsed_seconds"] = round(
                    perf_counter() - case_started, 4
                )

                continue

            if row["baseline_pass"]:

                row["repair_source"] = "original"

            else:

                strategies = ["repair"]

                if request.compare_regeneration:
                    strategies.append("regeneration")

                rng.shuffle(strategies)

                row["strategy_order"] = strategies

                for strategy in strategies:

                    if strategy == "regeneration":

                        row["regeneration_attempted"] = True

                        try:

                            retry = generate(
                                client,
                                case["prompt"],
                                0.4,
                                2048
                            )

                            retry["validation"] = (
                                validate_output(
                                    retry["output"],
                                    constraints,
                                    retry["finish_reason"]
                                )
                            )

                            row["regeneration"] = retry

                            row["regeneration_pass"] = (
                                verified(retry["validation"])
                            )

                        except Exception as error:

                            row["errors"].append({
                                "stage": "regeneration",
                                "type": type(error).__name__
                            })

                    else:

                        # ACRE currently accepts output text
                        # without its original finish reason.
                        # Skip truncated originals to avoid
                        # incorrectly accepting incomplete text.

                        if original["validation"]["truncated"]:

                            row["errors"].append({
                                "stage": "repair",
                                "type": "TruncatedOriginalSkipped"
                            })

                            continue

                        try:

                            repaired = run_repair(
                                RepairRequest(
                                    prompt=case["prompt"],
                                    expected_result=case["expected"],
                                    original_output=original["output"],
                                    max_attempts=request.max_attempts,
                                    evaluate_quality=False
                                )
                            )

                            row["repair"] = repaired

                            row["selected"] = (
                                repaired["selected"]
                            )

                            row["repair_source"] = (
                                repaired["repair_source"]
                            )

                            row["repair_tokens"] = (
                                repaired["metrics"][
                                    "observed_repair_tokens"
                                ]
                            )

                            row["repair_calls"] = (
                                repaired["metrics"][
                                    "repair_calls"
                                ]
                            )

                            row["final_pass"] = (
                                repaired["status"]
                                in [
                                    "verified_repair",
                                    "already_compliant"
                                ]
                                and verified(
                                    row["selected"]["validation"]
                                )
                            )

                        except Exception as error:

                            row["repair_tokens"] = None

                            row["errors"].append({
                                "stage": "repair",
                                "type": type(error).__name__
                            })

            row["elapsed_seconds"] = round(
                perf_counter() - case_started, 4
            )

        return {
            "id": str(uuid4()),
            "created_at": datetime.now(
                timezone.utc
            ).isoformat(),
            "protocol": "multitask-validation-v1",
            "dataset": "validation-cases-v1",
            "model": MODEL,
            "settings": request.model_dump(),
            "randomization_seed": seed,
            "summary": summarize(rows),
            "categories": [
                {
                    "category": category,
                    **summarize([
                        row for row in rows
                        if row["category"] == category
                    ])
                }
                for category in selected_categories
            ],
            "results": rows,
            "elapsed_seconds": round(
                perf_counter() - started, 4
            ),
            "limitations": [
                "Developer-authored test suite, not independently collected data.",
                "Only extracted mechanical constraints are scored.",
                "JSON syntax checks do not verify the required schema or values.",
                "Repair may alter semantic content.",
                "No semantic evaluator is used in this protocol.",
                "One regeneration is compared against the configured repair budget.",
                "Failed requests may have unobserved token costs.",
                "Generation failures are excluded from mechanical pass rates and reported separately.",
                "Truncated original responses are excluded from ACRE repair.",
                "Small sample sizes do not establish general reliability."
            ]
        }

    except Exception as error:

        print(
            "VALIDATION FAILED:",
            type(error).__name__,
            flush=True
        )

        raise HTTPException(
            503, "Validation experiment failed."
        )

    finally:

        try:

            if client is not None:
                client.close()

        finally:

            RESEARCH_LOCK.release()
