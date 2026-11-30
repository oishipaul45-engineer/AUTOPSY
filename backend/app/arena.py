from app.openrouter_provider import free_models, generate as openrouter_generate
from time import perf_counter
from threading import Lock
from types import SimpleNamespace

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.replay import get_client, MODEL
from app.advanced import judge

router = APIRouter(prefix="/api/arena")
ARENA_LOCK = Lock()


class ArenaRequest(BaseModel):
    prompt: str = Field(min_length=3, max_length=20000)
    expected_result: str = Field(min_length=3, max_length=10000)
    models: list[str] = Field(min_length=2, max_length=3)


def available_models(client):
    models = ["gemini-3.5-flash-lite"]

    try:
        models.extend(free_models())
    except Exception as error:
        print("OpenRouter discovery:", type(error).__name__)

    return sorted(set(models))


@router.get("/models")
def list_models():
    client = get_client()

    try:
        return {
            "models": available_models(client),
            "evaluation_model": MODEL
        }
    finally:
        client.close()


@router.post("/compare")
def compare(request: ArenaRequest):

    if not ARENA_LOCK.acquire(blocking=False):
        raise HTTPException(
            409, "An Arena comparison is already running."
        )

    client = None

    try:
        client = get_client()

        models = list(dict.fromkeys(request.models))
        allowed = available_models(client)

        if len(models) < 2:
            raise HTTPException(
                400, "Select at least two different models."
            )

        if any(model not in allowed for model in models):
            raise HTTPException(
                400, "A selected model is not available."
            )

        experiments = []
        failures = []

        for index, model in enumerate(models):

            started = perf_counter()

            try:
                response = openrouter_generate(
                    model, request.prompt
                ) if model.startswith("openrouter:") else client.models.generate_content(
                    model=model,
                    contents=request.prompt,
                    config={
                        "temperature": 0.4,
                        "max_output_tokens": 512
                    }
                )

                latency = round(
                    perf_counter() - started, 3
                )

                output = (response.text or "").strip()

                if not output:
                    raise RuntimeError("Empty response")

                usage = getattr(
                    response, "usage_metadata", None
                )

                candidates = (
                    getattr(response, "candidates", None)
                    or []
                )

                reason = (
                    str(candidates[0].finish_reason)
                    if candidates else ""
                )

                exp_id = f"ARENA-{index + 1}"

                experiments.append({
                    "id": exp_id,
                    "model": getattr(response, "actual_model", model),
                    "requested_model": model,
                    "prompt": request.prompt,
                    "repeats": 1,
                    "latency_seconds": latency,
                    "input_tokens": getattr(
                        usage, "prompt_token_count", None
                    ),
                    "output_tokens": getattr(
                        usage, "candidates_token_count", None
                    ),
                    "total_tokens": getattr(
                        usage, "total_token_count", None
                    ),
                    "outputs": [{
                        "id": f"{exp_id}-1",
                        "experiment_id": exp_id,
                        "repeat": 1,
                        "output": output,
                        "finish_reason": reason
                    }]
                })

            except Exception as error:

                failures.append({
                    "model": model,
                    "error_code": str(
                        getattr(error, "code", "unknown")
                    ),
                    "message": str(error) if type(error).__name__ == "ProviderError" else "Generation failed."
                })

        if not experiments:
            raise HTTPException(
                503, "All selected models failed."
            )

        evaluation_request = SimpleNamespace(
            prompt=request.prompt,
            expected_result=request.expected_result
        )

        judge(
            client,
            evaluation_request,
            experiments
        )

        ranked = sorted(
            experiments,
            key=lambda item: item["average_score"],
            reverse=True
        )

        return {
            "status": "completed",
            "prompt": request.prompt,
            "expected_result": request.expected_result,
            "evaluation_model": MODEL,
            "results": ranked,
            "failures": failures,
            "winner": (
                ranked[0]["model"]
                if len(ranked) > 1 and
                ranked[0]["average_score"] >
                ranked[1]["average_score"]
                else None
            ),
            "limitations": (
                "One generation per model. Scores are "
                "AI-assisted estimates, not proof of "
                "model superiority. Latency includes network "
                "overhead. Token accounting may differ "
                "between models."
            )
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Arena failed:", type(error).__name__)

        raise HTTPException(
            503, "Arena evaluation failed. Check backend logs."
        )

    finally:
        if client is not None:
            client.close()

        ARENA_LOCK.release()

