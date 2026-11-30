from afpm.uncertainty import analyze_uncertainty
from afpm.predict import predict
from afpm.structural import analyze_structure


def predict_v2(prompt, bundle):

    original = predict(prompt, bundle)
    structural = analyze_structure(prompt)

    for risk in original["risks"]:

        label = risk["label"]

        matching = [
            item
            for item in structural["evidence"]
            if item["label"] == label
        ]

        ml_flag = risk["flagged"]
        rule_flag = bool(matching)

        risk["ml_flagged"] = ml_flag
        risk["rule_flagged"] = rule_flag
        risk["flagged"] = ml_flag or rule_flag

        risk["evidence"] = matching

        if ml_flag and rule_flag:
            risk["detection_source"] = "ML + RULE"
        elif rule_flag:
            risk["detection_source"] = "RULE"
        elif ml_flag:
            risk["detection_source"] = "ML"
        else:
            risk["detection_source"] = "NONE"

    original["version"] = "AFPM-V2"
    original["structural_analysis"] = structural

    original["risks"].sort(
        key=lambda risk: (
            risk["flagged"],
            risk["rule_flagged"],
            risk["score"]
        ),
        reverse=True
    )

    original["disclaimer"] = (
        "Hybrid experimental structural risk detection. "
        "ML scores remain unchanged and are not calibrated "
        "failure probabilities. Rule flags are additional "
        "evidence and may produce false positives."
    )

    original["uncertainty"] = analyze_uncertainty(
        prompt, bundle, original
    )

    return original
