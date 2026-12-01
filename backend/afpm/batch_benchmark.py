import argparse
import csv
import json
import statistics
import time

from pathlib import Path
from datetime import datetime, timezone

from app.benchmark import BenchmarkRequest, run_benchmark


CASES = [

    {
        "id": "WORD-01",
        "category": "word_count",
        "prompt": "Explain photosynthesis in exactly 40 words.",
        "expected": "Explain photosynthesis in exactly 40 words."
    },

    {
        "id": "WORD-02",
        "category": "word_count",
        "prompt": "Explain gravity in exactly 25 words using simple language.",
        "expected": "Explain gravity in exactly 25 words using simple language."
    },

    {
        "id": "JSON-01",
        "category": "json",
        "prompt": 'Return only valid JSON containing the fields name, category and price for a fictional notebook.',
        "expected": 'Return only valid JSON containing the fields name, category and price for a fictional notebook.'
    },

    {
        "id": "JSON-02",
        "category": "json",
        "prompt": "Return only valid JSON containing three fictional books and their authors.",
        "expected": "Return only valid JSON containing three fictional books and their authors."
    },

    {
        "id": "CHAR-01",
        "category": "character_count",
        "prompt": "Describe cloud computing in at most 100 characters.",
        "expected": "Describe cloud computing in at most 100 characters."
    },

    {
        "id": "CHAR-02",
        "category": "character_count",
        "prompt": "Write a description of a library in at most 80 characters.",
        "expected": "Write a description of a library in at most 80 characters."
    },

    {
        "id": "PHRASE-01",
        "category": "required_phrase",
        "prompt": 'Explain machine learning in simple language. Must include "training data".',
        "expected": 'Explain machine learning in simple language. Must include "training data".'
    },

    {
        "id": "PHRASE-02",
        "category": "prohibited_phrase",
        "prompt": 'Explain electric vehicles. Do not include "petrol".',
        "expected": 'Explain electric vehicles. Do not include "petrol".'
    },

    {
        "id": "MULTI-01",
        "category": "combined",
        "prompt": 'Explain artificial intelligence in exactly 50 words. Must include "learning". Do not include "robot".',
        "expected": 'Explain artificial intelligence in exactly 50 words. Must include "learning". Do not include "robot".'
    },

    {
        "id": "MULTI-02",
        "category": "combined",
        "prompt": 'Describe renewable energy in exactly 35 words. Must include "solar". Do not include "coal".',
        "expected": 'Describe renewable energy in exactly 35 words. Must include "solar". Do not include "coal".'
    },

    {
        "id": "MULTI-03",
        "category": "combined",
        "prompt": 'Return only valid JSON containing a greeting. Must include "hello".',
        "expected": 'Return only valid JSON containing a greeting. Must include "hello".'
    },

    {
        "id": "MULTI-04",
        "category": "combined",
        "prompt": 'Explain databases in at most 150 characters. Must include "data".',
        "expected": 'Explain databases in at most 150 characters. Must include "data".'
    }
]


def mean(values):

    values = [
        v for v in values
        if v is not None
    ]

    return round(statistics.mean(values), 3) if values else None


def summarize(rows):

    summary = {}

    for group in ["BASELINE", "GENERIC", "AUTOPSY"]:

        selected = [
            r for r in rows
            if r["group"] == group
        ]

        if not selected:
            continue

        measured = [
            r for r in selected
            if r["compliance"] is not None
        ]

        summary[group] = {
            "completed_outputs": len(selected),
            "measured_outputs": len(measured),

            "mean_compliance": mean([
                r["compliance"] for r in measured
            ]),

            "full_compliance_rate": round(
                100 * sum(
                    r["fully_compliant"]
                    for r in measured
                ) / len(measured), 2
            ) if measured else None,

            "mean_hybrid_score": mean([
                r["hybrid_score"] for r in selected
            ]),

            "mean_total_tokens": mean([
                r["total_tokens"] for r in selected
            ]),

            "mean_latency_seconds": mean([
                r["latency_seconds"] for r in selected
            ]),

            "truncated_outputs": sum(
                r["truncated"] for r in selected
            )
        }

    return summary


def extract_rows(case, report):

    rows = []

    for group in report["groups"]:

        for output in group["outputs"]:

            validation = output["validation"]

            compliance = validation.get(
                "compliance_score"
            )

            truncated = bool(
                validation.get("truncated")
            )

            rows.append({

                "case_id": case["id"],
                "category": case["category"],
                "group": group["id"],
                "trial": output["repeat"],

                "compliance": compliance,

                "fully_compliant": (
                    compliance == 100
                    and not truncated
                    and not validation.get("conflicts")
                ),

                "hybrid_score": output.get("score"),

                "total_tokens": output.get(
                    "total_tokens"
                ),

                "latency_seconds": output.get(
                    "latency_seconds"
                ),

                "truncated": truncated
            })

    return rows


def write_results(folder, reports, rows, failures):

    result = {

        "protocol": "autopsy-batch-benchmark-v1",

        "updated_at": datetime.now(
            timezone.utc
        ).isoformat(),

        "dataset": "curated-constraint-tasks-v1",

        "completed_cases": len(reports),

        "failed_cases": failures,

        "summary": summarize(rows),

        "reports": reports,

        "limitations": [

            "Curated tasks, not an independent human-labelled dataset.",

            "Tests diagnosis-guided rewriting, not the full autonomous agent.",

            "Mechanical compliance is not equivalent to semantic correctness.",

            "Primary evaluator may share biases with the generation model.",

            "Reported generation token means exclude rewriting and evaluator overhead.",

            "API failures and incomplete trials must be considered.",

            "Small samples do not establish general superiority."

        ]
    }

    (folder / "benchmark_report.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False),
        encoding="utf-8"
    )

    if rows:

        with (folder / "benchmark_results.csv").open(
            "w", newline="", encoding="utf-8"
        ) as file:

            writer = csv.DictWriter(
                file,
                fieldnames=list(rows[0])
            )

            writer.writeheader()
            writer.writerows(rows)


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--cases", type=int, default=3
    )

    parser.add_argument(
        "--trials", type=int, default=2,
        choices=[2, 3]
    )

    parser.add_argument(
        "--confirm-cloud",
        action="store_true"
    )

    args = parser.parse_args()

    if not 1 <= args.cases <= len(CASES):
        parser.error("Cases must be between 1 and 12.")

    if not args.confirm_cloud:
        parser.error("Explicit --confirm-cloud required.")

    estimated_calls = args.cases * (
        3 * args.trials + 3
    )

    print("=" * 55)
    print("AUTOPSY / AUTOMATED SCIENTIFIC BENCHMARK")
    print("=" * 55)
    print("CASES:", args.cases)
    print("TRIALS PER GROUP:", args.trials)
    print("PLANNED MODEL CALLS:", estimated_calls)
    print("GROUPS: BASELINE / GENERIC / AUTOPSY")

    folder = Path(
        "afpm/validation/batch_"
        + datetime.now().strftime("%Y%m%d_%H%M%S")
    )

    folder.mkdir(parents=True, exist_ok=True)

    reports = []
    rows = []
    failures = []

    for index, case in enumerate(
        CASES[:args.cases], 1
    ):

        print()
        print("-" * 55)

        print(
            f"CASE {index}/{args.cases}:",
            case["id"],
            flush=True
        )

        try:

            report = run_benchmark(

                BenchmarkRequest(

                    prompt=case["prompt"],

                    expected_result=case["expected"],

                    trials=args.trials,

                    independent_evaluation=False
                )
            )

            reports.append({

                "case": case,

                "report": report
            })

            rows.extend(
                extract_rows(case, report)
            )

            print("CASE STATUS:", report["status"])

        except Exception as error:

            failures.append({

                "case_id": case["id"],

                "error_type": type(error).__name__,

                "status_code": getattr(
                    error, "status_code", None
                )
            })

            print(
                "CASE FAILED:",
                type(error).__name__
            )

            write_results(
                folder, reports, rows, failures
            )

            print("Stopping to avoid repeated API failures.")
            break

        write_results(
            folder, reports, rows, failures
        )

        time.sleep(5)

    print()
    print("=" * 55)
    print("BENCHMARK SUMMARY")
    print("=" * 55)

    print(
        json.dumps(
            summarize(rows),
            indent=2
        )
    )

    print("COMPLETED CASES:", len(reports))
    print("FAILED CASES:", len(failures))

    print("REPORT DIRECTORY:", folder.resolve())


if __name__ == "__main__":
    main()
