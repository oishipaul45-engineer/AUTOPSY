import argparse
import json

from pathlib import Path
from datetime import datetime, timezone

from app.repair import RepairRequest
from app.repair_adaptive import run_adaptive


CASES = [
    (
        "WORD-01",
        "Explain AI in exactly 10 words.",
        "AI helps computers learn patterns from data.",
        "lite"
    ),
    (
        "CHAR-01",
        "Describe databases in at most 60 characters.",
        "Databases are organized collections of information that allow applications to store, manage and retrieve data efficiently.",
        "lite"
    ),
    (
        "PHRASE-01",
        'Explain machine learning. Must include "training data".',
        "Machine learning allows computers to recognize patterns and improve predictions using examples.",
        "lite"
    ),
    (
        "PHRASE-02",
        'Explain electric vehicles. Do not include "petrol".',
        "Electric vehicles use batteries instead of petrol to power their motors.",
        "lite"
    ),
    (
        "JSON-01",
        "Return only valid JSON.",
        '```json\n{"status":"online","version":"2.0"}\n```',
        "local"
    ),
    (
        "MULTI-01",
        'Explain solar energy in exactly 15 words. Must include "sunlight". Do not include "coal".',
        "Solar energy provides renewable electricity and reduces dependence on coal.",
        "full"
    )
]


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--confirm-cloud",
        action="store_true"
    )

    args = parser.parse_args()

    folder = Path(
        "afpm/validation/adaptive_"
        + datetime.now().strftime("%Y%m%d_%H%M%S")
    )

    folder.mkdir(parents=True, exist_ok=True)

    results = []

    def save():

        (folder / "adaptive_report.json").write_text(
            json.dumps({
                "protocol": "adaptive-benchmark-v1",
                "cloud_enabled": args.confirm_cloud,
                "results": results
            }, indent=2, ensure_ascii=False),
            encoding="utf-8"
        )

    print("=" * 55)
    print("AUTOPSY / ACRE ADAPTIVE BENCHMARK")
    print("=" * 55)

    print("CASES:", len(CASES))
    print("CLOUD ENABLED:", args.confirm_cloud)
    print("MAXIMUM PLANNED CLOUD CALLS:",
          10 if args.confirm_cloud else 0)

    for case_id, prompt, output, expected_strategy in CASES:

        print("\n" + "-" * 55)
        print("CASE:", case_id)
        print("EXPECTED STRATEGY:", expected_strategy)

        try:

            report = run_adaptive(

                RepairRequest(
                    prompt=prompt,
                    expected_result=prompt,
                    original_output=output,
                    max_attempts=2,
                    evaluate_quality=False
                ),

                allow_cloud=args.confirm_cloud
            )

            actual_strategy = (
                "local"
                if report["selected_strategy"] == "local"
                else report["initial_strategy"]
            )

            correct_route = (
                actual_strategy == expected_strategy
            )

            results.append({
                "case_id": case_id,
                "expected_strategy": expected_strategy,
                "actual_strategy": actual_strategy,
                "routing_correct": correct_route,
                "report": report
            })

            save()

            print("ROUTING:", actual_strategy)
            print("ROUTING CORRECT:", correct_route)
            print("STATUS:", report["status"])
            print("SELECTED:", report["selected_strategy"])
            print("OUTPUT:", report["selected"]["output"])
            print("METRICS:", report["metrics"])

            if report["status"] == "provider_failure":
                print("Provider failure. Stopping safely.")
                break

        except Exception as error:

            results.append({
                "case_id": case_id,
                "error_type": type(error).__name__,
                "error_code": str(
                    getattr(error, "code", "unknown")
                )
            })

            save()

            print("EXECUTION FAILURE:", type(error).__name__)
            break

    completed = [
        r for r in results if "report" in r
    ]

    verified = [
        r for r in completed
        if r["report"]["status"] == "verified_repair"
    ]

    metrics = [
        r["report"]["metrics"] for r in completed
    ]

    tokens = [
        m["observed_repair_tokens"] for m in metrics
    ]

    print("\n" + "=" * 55)
    print("FINAL ADAPTIVE RESULTS")
    print("=" * 55)

    print("PLANNED CASES:", len(CASES))
    print("RETURNED REPORTS:", len(completed))

    print("CORRECT ROUTES:", sum(
        r["routing_correct"] for r in completed
    ))

    print("VERIFIED REPAIRS:", len(verified))

    print("LOCAL REPAIRS:", sum(
        m["local_repairs"] for m in metrics
    ))

    print("CLOUD CALLS:", sum(
        m["repair_calls"] for m in metrics
    ))

    print("OBSERVED TOKENS:",
        sum(tokens)
        if all(t is not None for t in tokens)
        else "Incomplete accounting"
    )

    print("COMPLETE TOKEN ACCOUNTING:", all(
        m["complete_token_accounting"] for m in metrics
    ))

    print("TOTAL LATENCY:", round(sum(
        m["elapsed_seconds"] for m in metrics
    ), 3))

    print("REPORT:", folder.resolve())


if __name__ == "__main__":
    main()
