import json
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/afpm")

ARTIFACTS = (
    Path(__file__).resolve().parents[1]
    / "afpm" / "artifacts"
)

class PredictionRequest(BaseModel):
    prompt: str = Field(min_length=3, max_length=20000)

@lru_cache(maxsize=1)
def get_model():
    from afpm.predict import load_model
    return load_model(ARTIFACTS / "afpm.joblib")

@router.get("/metrics")
def metrics():
    path = ARTIFACTS / "metrics.json"

    if not path.exists():
        raise HTTPException(503, "Training metrics unavailable.")

    return json.loads(path.read_text(encoding="utf-8"))

@router.post("/predict")
def scan(request: PredictionRequest):
    if not request.prompt.strip():
        raise HTTPException(400, "Prompt cannot be empty.")

    try:
        from afpm.predict import predict
        return predict(request.prompt, get_model())

    except Exception as error:
        print("AFPM inference error:", type(error).__name__)
        raise HTTPException(503, "Local prediction unavailable.")


@router.post("/predict-v2")
def scan_v2(request: PredictionRequest):

    if not request.prompt.strip():
        raise HTTPException(400, "Prompt cannot be empty.")

    try:
        from afpm.hybrid_predict import predict_v2
        return predict_v2(request.prompt, get_model())

    except Exception as error:
        print("AFPM V2 error:", type(error).__name__)
        raise HTTPException(503, "Hybrid prediction unavailable.")
