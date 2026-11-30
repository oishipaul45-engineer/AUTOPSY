from time import perf_counter

from app.prediction import get_model
from afpm.hybrid_predict import predict_v2


def run_local_prediction(prompt):

    started = perf_counter()

    try:

        bundle = get_model()

        loaded = perf_counter()

        prediction = predict_v2(prompt, bundle)

        finished = perf_counter()

        return {
            "status": "available",
            "execution": "local_ml_inference",
            "model_load_ms": round(
                (loaded - started) * 1000, 4
            ),
            "inference_ms": round(
                (finished - loaded) * 1000, 4
            ),
            "total_ms": round(
                (finished - started) * 1000, 4
            ),
            "external_api_calls": 0,
            "external_api_tokens": 0,
            "prediction": prediction
        }

    except Exception as error:

        return {
            "status": "unavailable",
            "execution": "local_ml_inference",
            "error_type": type(error).__name__,
            "message": (
                "Local AFPM model unavailable. "
                "Deterministic diagnostics remain operational."
            ),
            "external_api_calls": 0,
            "external_api_tokens": 0,
            "total_ms": round(
                (perf_counter() - started) * 1000, 4
            )
        }
