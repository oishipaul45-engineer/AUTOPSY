from app.offline_prediction import run_local_prediction
from time import perf_counter

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.hybrid import (
    extract_constraints,
    validate_output
)
from app.repair import (
    repair_conflicts,
    verified
)
from app.local_repair import try_local_repair
from afpm.structural import analyze_structure


router = APIRouter(prefix="/api/offline")


class OfflineRequest(BaseModel):

    prompt: str = Field(
        min_length=3, max_length=8000
    )

    output: str = Field(
        min_length=1, max_length=20000
    )


@router.get("/status")
def offline_status():

    return {
        "mode": "local",
        "external_api_required": False,
        "capabilities": [
            "structural_analysis",
            "constraint_extraction",
            "conflict_detection",
            "mechanical_validation",
            "local_json_repair",
            "local_afpm_prediction",
            "local_uncertainty_analysis"
        ]
    }


@router.post("/diagnose")
def diagnose(request: OfflineRequest):

    started = perf_counter()

    constraints = extract_constraints(
        request.prompt, ""
    )

    conflicts = repair_conflicts(constraints)

    before = validate_output(
        request.output,
        constraints
    )

    structural = analyze_structure(
        request.prompt
    )

    afpm = run_local_prediction(
        request.prompt
    )


    selected = request.output
    after = before
    repair = None

    if conflicts:

        status = "conflicting_constraints"

    elif not constraints:

        status = "no_supported_constraints"

    elif verified(before):

        status = "already_compliant"

    else:

        repair = try_local_repair(
            request.output,
            constraints
        )

        if repair is not None:

            selected = repair["output"]
            after = repair["validation"]
            status = "verified_local_repair"

        else:

            status = "requires_further_repair"

    return {
        "mode": "live_local_execution",
        "status": status,
        "prompt": request.prompt,
        "original_output": request.output,
        "selected_output": selected,
        "constraints": constraints,
        "conflicts": conflicts,
        "structural_analysis": structural,
        "afpm": afpm,
        "before": before,
        "after": after,
        "repair": repair,
        "external_api_calls": 0,
        "external_api_tokens": 0,
        "elapsed_ms": round(
            (perf_counter() - started) * 1000, 4
        ),
        "limitations": [
            "Only supported mechanical constraints are verified.",
            "No semantic or factual correctness evaluation is performed.",
            "Local repair is restricted to supported JSON transformations.",
            "Unresolved cases are not automatically sent to external models."
        ]
    }
