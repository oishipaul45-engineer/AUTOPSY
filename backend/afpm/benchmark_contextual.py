import argparse
import json

from pathlib import Path
from collections import Counter

from app.semantic_evaluator import evaluate_semantics
from afpm.benchmark_adaptive import CASES


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--confirm-cloud",
        action="store_true"
    )

    parser.add_argument(
        "--limit",
        type=int,
        choices=range(1, 7),
        default=6
    )

    args = parser.parse_args()

    source = Path(
        "afpm/validation/adaptive_20261201_161115/"
        "adaptive_report.json"
    )

    data = json.loads(
        source.read_text(encoding="utf-8-sig")
    )

    prompts = {
        case[0]: case[1]
        for case in CASES
    }

    results = []

    folder = source.parent

    destination = folder / (
        "contextual_semantic_cloud.json"
        if args.confirm_cloud
        else "contextual_semantic_offline.json"
    )

    print("=" * 55)
    print("AUTOPSY / CONTEXTUAL SEMANTIC EVALUATION")
    print("=" * 55)

    print("CLOUD ENABLED:", args.confirm_cloud)

    print(
        "MAXIMUM CLOUD CALLS:",
        args.limit if args.confirm_cloud else 0
    )

    for case in data["results"]:

        if len(results) >= args.limit:
            break

        report = case.get("report")

        if not report:
            continue

        if report["status"] != "verified_repair":
            continue

        case_id = case["case_id"]

        prompt = prompts[case_id]

        result = evaluate_semantics(

            prompt,

            report["original"]["output"],

            report["selected"]["output"],

            allow_cloud=args.confirm_cloud
        )

        results.append({
            "case_id": case_id,
            "assessment": result
        })

        destination.write_text(
            json.dumps(
                results,
                indent=2,
                ensure_ascii=False
            ),
            encoding="utf-8"
        )

        print("\nCASE:", case_id)

        print(
            "LOCAL RISK:",
            result["local_assessment"]["risk"]
        )

        print("STATUS:", result["status"])

        contextual = result["contextual_assessment"]

        if contextual:

            print("VERDICT:", contextual["verdict"])

            print(
                "MEANING:",
                contextual["meaning_preservation"]
            )

            print(
                "FACTUAL CONSISTENCY:",
                contextual["factual_consistency"]
            )

            print(
                "EXPLANATION:",
                contextual["explanation"]
            )

        print("METRICS:", result["metrics"])

        if result["status"] == "evaluation_failed":

            print("ERROR:", result.get("error"))

            print("Stopping after evaluation failure.")
            break

    evaluated = [
        r["assessment"]["contextual_assessment"]
        for r in results
        if r["assessment"]["status"] == "evaluated"
    ]

    distribution = Counter(
        item["verdict"] for item in evaluated
    )

    metrics = [
        r["assessment"]["metrics"]
        for r in results
    ]

    tokens = [
        m["observed_tokens"] for m in metrics
    ]

    print("\n" + "=" * 55)
    print("FINAL CONTEXTUAL RESULTS")
    print("=" * 55)

    print("CASES PROCESSED:", len(results))
    print("EVALUATED:", len(evaluated))
    print("VERDICTS:", dict(distribution))

    print("CLOUD CALLS:", sum(
        m["external_calls"] for m in metrics
    ))

    print(
        "OBSERVED TOKENS:",
        sum(tokens)
        if all(t is not None for t in tokens)
        else "Incomplete accounting"
    )

    print("REPORT:", destination.resolve())


if __name__ == "__main__":
    main()
