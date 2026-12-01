from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import Field

from app.repair import RepairRequest
from app.repair_adaptive import run_adaptive
from app.semantic_guard import run_guarded_repair


router = APIRouter(prefix="/api/repair")


class AdvancedRepairRequest(RepairRequest):

    mode: Literal[
        "adaptive",
        "guarded"
    ] = "guarded"

    allow_repair_cloud: bool = False

    allow_semantic_cloud: bool = False

    max_attempts: int = Field(
        default=2,
        ge=1,
        le=3
    )


def normalize_report(adaptive, guard=None):

    selected = adaptive["selected"]

    report = {
        **adaptive,

        "repair_source": (
            "local"
            if adaptive["selected_strategy"] == "local"
            else "model"
            if adaptive["selected_strategy"] in {
                "lite", "full"
            }
            else "original"
        ),

        "quality": None,

        "quality_error": None,

        "metrics": {
            **adaptive["metrics"],
            "evaluation_calls": 0
        }
    }

    if guard is not None:

        report["guard"] = {

            "mechanical_pass":
                guard["mechanical_pass"],

            "accepted_repair":
                guard["accepted_repair"],

            "recommendation":
                guard["recommendation"],

            "recommended_output":
                guard["recommended_output"],

            "local_assessment":
                guard["local_semantic_assessment"],

            "contextual_assessment":
                guard["contextual_semantic_assessment"],

            "metrics":
                guard["metrics"]
        }

        report["metrics"]["evaluation_calls"] = (
            guard["metrics"]["semantic_calls"]
        )

        report["metrics"]["elapsed_seconds"] = (
            guard["metrics"]["elapsed_seconds"]
        )

        report["limitations"] = list(
            dict.fromkeys(
                adaptive["limitations"]
                + guard["limitations"]
            )
        )

    return report


@router.post("/advanced")
def advanced_repair(
    request: AdvancedRepairRequest
):

    try:

        if request.mode == "adaptive":

            report = run_adaptive(
                request,
                allow_cloud=request.allow_repair_cloud
            )

            return normalize_report(report)

        guard = run_guarded_repair(
            request,
            allow_repair_cloud=(
                request.allow_repair_cloud
            ),
            allow_semantic_cloud=(
                request.allow_semantic_cloud
            )
        )

        return normalize_report(
            guard["repair"],
            guard
        )

    except HTTPException:
        raise

    except Exception as error:

        print(
            "ADVANCED REPAIR FAILED:",
            type(error).__name__,
            flush=True
        )

        raise HTTPException(
            503,
            "Advanced repair temporarily unavailable."
        )
