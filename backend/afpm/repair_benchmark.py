import json
import random
import argparse

from pathlib import Path
from datetime import datetime, timezone
from time import perf_counter

from app.replay import get_client, MODEL
from app.benchmark import generate
from app.repair import RepairRequest, run_repair
from app.hybrid import extract_constraints, validate_output


SOURCE = Path(
    "afpm/validation/batch_20261201_155431"
    "/benchmark_report.json"
)

MAX_ATTEMPTS = 2


def compliant(validation):

    return (
        validation["total_checks"] > 0
        and validation["compliance_score"] == 100
        and not validation["truncated"]
        and not validation["conflicts"]
    )


def regenerate(prompt, expected):

    client = get_client()
    attempts = []

    constraints = extract_constraints(prompt, expected)

    try:

        for index in range(MAX_ATTEMPTS):

            output = generate(
                client, prompt, 0.4, 2048
            )

            validation = validate_output(
                output["output"],
                constraints,
                output.get("finish_reason", "")
            )

            attempts.append({
                **output,
                "validation": validation
            })

            if compliant(validation):
                break

    finally:

        client.close()

    return attempts


def run_acre(prompt, expected, output):

    return run_repair(
        RepairRequest(
            prompt=prompt,
            expected_result=expected,
            original_output=output,
            max_attempts=MAX_ATTEMPTS,
            evaluate_quality=False
        )
    )


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--confirm-cloud",
        action="store_true"
    )

    args = parser.parse_args()

    if not args.confirm_cloud:
        parser.error("--confirm-cloud required")

    data = json.loads(
        SOURCE.read_text(encoding="utf-8")
    )

    folder = SOURCE.parent

    results = []
    samples = []

    for item in data["reports"]:

        report = item["report"]

        for group in report["groups"]:

            for output in group["outputs"]:

                if compliant(output["validation"]):
                    continue

                samples.append({
                    "id": item["case"]["id"] + "-" + output["id"],
                    "prompt": report["original_prompt"],
                    "expected": report["expected_result"],
                    "output": output["output"],
                    "before": output["validation"]
                })

    print("AUTOPSY / REPAIR EFFECTIVENESS BENCHMARK")
    print("MODEL:", MODEL)
    print("FAILED RESPONSES:", len(samples))
    print("MAXIMUM PLANNED GENERATION CALLS:", len(samples) * 4)

    rng = random.Random(42)

    def save():

        (folder / "repair_comparison.json").write_text(

            json.dumps({
                "protocol": "matched-repair-benchmark-v1",
                "model": MODEL,
                "sample_count": len(samples),
                "max_attempts_per_method": MAX_ATTEMPTS,
                "results": results,
                "updated_at": datetime.now(
                    timezone.utc
                ).isoformat()
            }, indent=2, ensure_ascii=False),

            encoding="utf-8"
        )

    for index, sample in enumerate(samples, 1):

        print("\n" + "=" * 50)

        print(
            "SAMPLE:", index, "/", len(samples),
            sample["id"],
            flush=True
        )

        print(
            "ORIGINAL WORD COUNT:",
            sample["before"]["word_count"]
        )

        order = ["ACRE", "REGENERATION"]
        rng.shuffle(order)

        row = {
            **sample,
            "execution_order": order,
            "methods": {}
        }

        results.append(row)

        for method in order:

            print("RUNNING:", method, flush=True)

            started = perf_counter()

            try:

                if method == "ACRE":

                    report = run_acre(
                        sample["prompt"],
                        sample["expected"],
                        sample["output"]
                    )

                    row["methods"][method] = {
                        "status": "returned",
                        "report": report
                    }

                    print("ACRE STATUS:", report.get("status"))

                else:

                    attempts = regenerate(
                        sample["prompt"],
                        sample["expected"]
                    )

                    success = any(
                        compliant(a["validation"])
                        for a in attempts
                    )

                    row["methods"][method] = {
                        "status": "returned",
                        "success": success,
                        "attempts": attempts
                    }

                    print("REGENERATION SUCCESS:", success)

                    print("WORD COUNTS:", [
                        a["validation"]["word_count"]
                        for a in attempts
                    ])

                row["methods"][method]["elapsed_seconds"] = round(
                    perf_counter() - started, 3
                )

                save()

            except Exception as error:

                row["methods"][method] = {
                    "status": "failed",
                    "error_type": type(error).__name__,
                    "error_code": str(
                        getattr(
                            error,
                            "code",
                            getattr(error, "status_code", "unknown")
                        )
                    )
                }

                save()

                print(
                    "PROVIDER OR EXECUTION FAILURE:",
                    type(error).__name__
                )

                print("PARTIAL RESULTS SAVED")
                return

    print("\nEXPERIMENT FINISHED")

    print(
        "REPORT:",
        (folder / "repair_comparison.json").resolve()
    )


if __name__ == "__main__":
    main()
