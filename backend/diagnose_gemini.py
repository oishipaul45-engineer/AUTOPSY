from app.replay import MODEL, get_client, EvaluationBatch

client = get_client()

print("ACTIVE MODEL:", MODEL)

try:
    print("\nTEST 1: TEXT GENERATION")

    response = client.models.generate_content(
        model=MODEL,
        contents="Reply with READY only.",
        config={
            "temperature": 0.4,
            "max_output_tokens": 1024
        }
    )

    print("RESPONSE:", response.text)
    print("TEXT GENERATION SUCCESSFUL")

    print("\nTEST 2: STRUCTURED EVALUATION")

    response = client.models.generate_content(
        model=MODEL,
        contents=(
            "Evaluate response A, which says Hello. "
            "Return one evaluation with ID A."
        ),
        config={
            "temperature": 0,
            "max_output_tokens": 2048,
            "response_mime_type": "application/json",
            "response_schema": EvaluationBatch
        }
    )

    result = EvaluationBatch.model_validate_json(
        response.text or ""
    )

    print(result.model_dump_json(indent=2))

    print("\nSTRUCTURED EVALUATION SUCCESSFUL")
    print("ALL TESTS PASSED")

except Exception as error:
    print("\nTEST FAILED")
    print("ERROR TYPE:", type(error).__name__)
    print("ERROR CODE:", getattr(error, "code", "unknown"))
    print("ERROR MESSAGE:", getattr(error, "message", "Unavailable"))

finally:
    client.close()
