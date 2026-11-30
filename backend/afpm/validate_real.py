import csv
import json
from pathlib import Path

import numpy as np

from afpm.predict import load_model, predict

from sklearn.metrics import (
    classification_report,
    f1_score,
    accuracy_score,
    multilabel_confusion_matrix,
    hamming_loss
)

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "validation"
OUTPUT = DATA / "validation_metrics.json"

DATA.mkdir(exist_ok=True)

MODEL = load_model()
LABELS = list(MODEL["labels"])


def prepare():

    path = DATA / "human_validation.csv"

    if path.exists():
        print("Existing dataset preserved:", path)
        return

    fields = [
        "sample_id",
        "prompt",
        "source",
        "annotator",
        "annotation_notes"
    ] + LABELS

    with path.open(
        "w", encoding="utf-8", newline=""
    ) as f:

        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()

    print("VALIDATION TEMPLATE CREATED")
    print(path)

    print("\nAFPM LABELS:")
    for label in LABELS:
        print("-", label)


def evaluate():

    path = DATA / "human_validation.csv"

    if not path.exists():
        raise SystemExit("Create the validation template first.")

    rows = list(csv.DictReader(
        path.open(encoding="utf-8-sig")
    ))

    if not rows:
        raise SystemExit("No labelled validation samples yet.")

    truth = []
    predictions = []
    evidence = []

    seen_prompts = set()
    seen_ids = set()

    for row in rows:

        prompt = row["prompt"].strip()
        sample_id = row["sample_id"].strip()

        if not prompt or not sample_id:
            raise ValueError("Prompt and sample ID required.")

        if sample_id in seen_ids:
            raise ValueError("Duplicate sample ID.")

        if prompt.casefold() in seen_prompts:
            raise ValueError("Duplicate prompt.")

        if not row["annotator"].strip():
            raise ValueError("Annotator required.")

        if not row["source"].strip():
            raise ValueError("Source required.")

        seen_prompts.add(prompt.casefold())
        seen_ids.add(sample_id)

        actual = []

        for label in LABELS:

            value = row[label].strip()

            if value not in ("0", "1"):
                raise ValueError(
                    f"Invalid annotation: {sample_id}/{label}"
                )

            actual.append(int(value))

        result = predict(prompt, MODEL)

        risk_map = {
            risk["label"]: int(risk["flagged"])
            for risk in result["risks"]
        }

        predicted = [
            risk_map[label] for label in LABELS
        ]

        truth.append(actual)
        predictions.append(predicted)

        evidence.append({
            "sample_id": sample_id,
            "expected": dict(zip(LABELS, actual)),
            "predicted": dict(zip(LABELS, predicted))
        })

    y_true = np.asarray(truth)
    y_pred = np.asarray(predictions)

    confusion = multilabel_confusion_matrix(
        y_true, y_pred
    )

    per_label = {}

    for label, matrix, actual in zip(
        LABELS, confusion, y_true.T
    ):

        tn, fp, fn, tp = matrix.ravel()

        per_label[label] = {
            "true_positive": int(tp),
            "true_negative": int(tn),
            "false_positive": int(fp),
            "false_negative": int(fn),
            "positive_support": int(actual.sum()),
            "negative_support": int(
                len(actual) - actual.sum()
            )
        }

    report = {
        "dataset": "human-labelled structural risks",
        "samples": len(rows),
        "model": MODEL["model_name"],
        "training_source": MODEL["training_source"],
        "macro_f1": float(f1_score(
            y_true, y_pred,
            average="macro",
            zero_division=0
        )),
        "micro_f1": float(f1_score(
            y_true, y_pred,
            average="micro",
            zero_division=0
        )),
        "exact_match_accuracy": float(
            accuracy_score(y_true, y_pred)
        ),
        "hamming_loss": float(
            hamming_loss(y_true, y_pred)
        ),
        "classification_report": classification_report(
            y_true,
            y_pred,
            target_names=LABELS,
            output_dict=True,
            zero_division=0
        ),
        "confusion_by_label": per_label,
        "sample_predictions": evidence,
        "limitations": [
            "Metrics depend on annotation quality.",
            "Dataset provenance is supplied by annotators.",
            "Structural risks are not observed LLM failures.",
            "Small samples are exploratory."
        ]
    }

    OUTPUT.write_text(
        json.dumps(report, indent=2),
        encoding="utf-8"
    )

    print("\nVALIDATION COMPLETE")
    print("Samples:", len(rows))
    print("Macro F1:", report["macro_f1"])
    print("Micro F1:", report["micro_f1"])
    print("Exact match:", report["exact_match_accuracy"])
    print("Report:", OUTPUT)


if __name__ == "__main__":

    import sys

    if "--evaluate" in sys.argv:
        evaluate()
    else:
        prepare()
