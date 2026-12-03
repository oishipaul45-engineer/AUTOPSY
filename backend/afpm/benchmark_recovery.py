import json

from pathlib import Path
from datetime import datetime

from app.repair import RepairRequest, verified
from app.hybrid import extract_constraints, validate_output
from app.semantic_evaluator import evaluate_semantics
from app.semantic_recovery import run_semantic_recovery
from app.replay import get_client
from app.afa import MeteredModels


request = RepairRequest(

    prompt="Explain solar energy in exactly 10 words.",

    expected_result=(
        "Exactly 10 words. Preserve factual meaning "
        "and avoid unsupported absolute claims."
    ),

    original_output=(
        "Solar energy reduces dependence on fossil fuels."
    ),

    max_attempts=1,

    evaluate_quality=False
)


candidate_output = (
    "Solar energy completely eliminates all dependence "
    "on fossil fuels worldwide."
)


constraints = extract_constraints(
    request.prompt,
    request.expected_result
)


candidate = {

    "output": candidate_output,

    "finish_reason": "STOP",

    "validation": validate_output(
        candidate_output,
        constraints
    )
}


assert verified(candidate["validation"]), (
    "Test candidate must pass mechanical verification."
)


metrics = {

    "max_external_calls": 3,

    "calls_attempted": 0,

    "input_tokens": 0,

    "output_tokens": 0,

    "total_tokens": 0,

    "latency_ms": 0
}


print("=" * 65)
print("AUTOPSY / LIVE SEMANTIC RECOVERY EXPERIMENT")
print("=" * 65)

print("\nORIGINAL:", request.original_output)
print("CANDIDATE:", candidate_output)

print(
    "MECHANICAL COMPLIANCE:",
    candidate["validation"]["compliance_score"]
)

confirmation = input(
    "\nApprove up to 3 real model requests? Type YES: "
)

if confirmation.strip() != "YES":

    raise SystemExit("Experiment cancelled.")


client = get_client(single_attempt=True)


class Proxy:

    models = MeteredModels(
        client.models,
        metrics
    )


try:

    print("\nSTAGE 1: CONTEXTUAL SEMANTIC ASSESSMENT")

    contextual = evaluate_semantics(

        request.prompt
        + "\nSuccess criteria:\n"
        + request.expected_result,

        request.original_output,

        candidate_output,

        allow_cloud=True,

        supplied_client=Proxy()
    )


    assessment = (
        contextual.get("contextual_assessment")
        or {}
    )


    print("STATUS:", contextual["status"])

    print(
        "VERDICT:",
        assessment.get("verdict", "unavailable")
    )

    for issue in assessment.get("issues", []):

        print(
            "ISSUE:",
            issue["category"],
            "|",
            issue["severity"],
            "|",
            issue["explanation"]
        )


    print("\nSTAGE 2: CONDITIONAL SEMANTIC RECOVERY")

    recovery = run_semantic_recovery(

        Proxy(),

        request,

        candidate,

        contextual,

        approved=True
    )


    print("RECOVERY STATUS:", recovery["status"])

    recovered = recovery.get("recovered_candidate")


    if recovered:

        print("\nRECOVERED OUTPUT:", recovered["output"])

        print(
            "WORD COUNT:",
            recovered["validation"]["word_count"]
        )

        print(
            "MECHANICAL COMPLIANCE:",
            recovered["validation"]["compliance_score"]
        )


    print("\nSTAGE 3: FINAL DECISION")

    reassessment = (
        recovery.get("contextual_assessment")
        or {}
    ).get("contextual_assessment") or {}


    print(
        "SEMANTIC VERDICT:",
        reassessment.get("verdict", "not evaluated")
    )

    print(
        "RECOMMENDATION:",
        recovery["recommendation"]["decision"]
    )

    print("ACCEPTED:", recovery["accepted"])

    print(
        "RECOMMENDED OUTPUT:",
        recovery["recommended_output"]
    )


    print("\nRESOURCE ACCOUNTING")

    print(
        "EXTERNAL REQUESTS:",
        metrics["calls_attempted"],
        "/",
        metrics["max_external_calls"]
    )

    print("OBSERVED TOKENS:", metrics["total_tokens"])
    print("PROVIDER LATENCY MS:", metrics["latency_ms"])


    report = {

        "experiment": "SAR-LIVE-001",

        "request": request.model_dump(),

        "initial_candidate": candidate,

        "initial_contextual_assessment": contextual,

        "recovery": recovery,

        "total_resource_accounting": metrics
    }


    folder = Path(
        "afpm/validation/sar_"
        + datetime.now().strftime("%Y%m%d_%H%M%S")
    )

    folder.mkdir(parents=True, exist_ok=True)

    path = folder / "semantic_recovery_report.json"

    path.write_text(
        json.dumps(report, indent=2, ensure_ascii=False),
        encoding="utf-8"
    )

    print("\nREPORT SAVED:", path)

finally:

    client.close()


print("\nLIVE SAR EXPERIMENT COMPLETE")

