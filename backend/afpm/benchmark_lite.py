import json

from pathlib import Path
from app.repair_lite import repair_lite

SOURCE = Path(
    "afpm/validation/batch_20261201_155431"
    "/repair_comparison.json"
)

data = json.loads(
    SOURCE.read_text(encoding="utf-8")
)

results = []

destination = SOURCE.parent / "acre_lite_comparison.json"

print("=" * 55)
print("AUTOPSY / ACRE-LITE BENCHMARK")
print("=" * 55)

for index, sample in enumerate(data["results"], 1):

    print("\nSAMPLE:", index, sample["id"])

    try:

        report = repair_lite(
            sample["prompt"],
            sample["expected"],
            sample["output"],
            max_attempts=2
        )

        results.append({
            "id": sample["id"],
            "status": "returned",
            "report": report
        })

        print("STATUS:", report["status"])

        print(
            "FINAL WORD COUNT:",
            report["after"]["word_count"]
        )

        print(
            "METRICS:",
            report.get("metrics")
        )

    except Exception as error:

        results.append({
            "id": sample["id"],
            "status": "failed",
            "error_type": type(error).__name__,
            "error_code": str(
                getattr(error, "code", "unknown")
            )
        })

        print("EXPERIMENT FAILED:", type(error).__name__)

        destination.write_text(
            json.dumps(results, indent=2),
            encoding="utf-8"
        )

        break

    destination.write_text(
        json.dumps(results, indent=2),
        encoding="utf-8"
    )

completed = [
    r["report"] for r in results
    if r["status"] == "returned"
]

successes = [
    r for r in completed
    if r["status"] == "verified_repair"
]

metrics = [
    r["metrics"] for r in completed
    if "metrics" in r
]

tokens = [
    m["observed_repair_tokens"]
    for m in metrics
]

print("\n" + "=" * 55)
print("ACRE-LITE FINAL RESULTS")
print("=" * 55)

print("PLANNED SAMPLES:", len(data["results"]))
print("COMPLETED:", len(completed))
print("VERIFIED REPAIRS:", len(successes))

print("TOTAL ATTEMPTS:", sum(
    m["repair_calls"] for m in metrics
))

print("TOTAL TOKENS:",
    sum(tokens)
    if all(t is not None for t in tokens)
    else "Incomplete token accounting"
)

print("TOTAL LATENCY:", round(sum(
    m["elapsed_seconds"] for m in metrics
), 3))

print("REPORT:", destination.resolve())
