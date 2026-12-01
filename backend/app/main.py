from app.security import SecurityMiddleware
from app.security_config import (
    ALLOWED_ORIGINS,
    PRODUCTION
)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime, timezone
from uuid import uuid4

from app.schemas import InvestigationRequest
from app.engine import generate_mutations


app = FastAPI(
    title="AUTOPSY API",
    description="Evidence-driven prompt investigation engine.",
    version="0.1.0",
    docs_url=None if PRODUCTION else "/docs",
    redoc_url=None if PRODUCTION else "/redoc",
    openapi_url=None if PRODUCTION else "/openapi.json"
)


app.add_middleware(SecurityMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


@app.get("/")
def root():
    return {
        "name": "AUTOPSY",
        "message": "Every failed prompt leaves a trace.",
        "status": "online",
        "version": "0.1.0"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "mutation_engine": "online",
        "model_replay": "not_configured",
        "evaluation_engine": "not_configured"
    }


@app.post("/api/investigate/prepare")
def prepare_investigation(
    request: InvestigationRequest
):
    mutations = generate_mutations(request.prompt)

    experiments = [
        {
            "id": "BASELINE",
            "type": "baseline",
            "prompt": request.prompt,
            "repeats": request.repeats,
            "status": "untested"
        }
    ]

    for index, mutation in enumerate(mutations, start=1):
        experiments.append({
            "id": f"EXP-{index:03d}",
            "type": mutation["type"],
            "fragment": mutation["fragment"],
            "prompt": mutation["modified_prompt"],
            "hypothesis": mutation["hypothesis"],
            "repeats": request.repeats,
            "status": "untested"
        })

    return {
        "case_id": str(uuid4()),
        "created_at": datetime.now(
            timezone.utc
        ).isoformat(),

        "status": "prepared",

        "original_prompt": request.prompt,
        "failed_output": request.failed_output,
        "expected_result": request.expected_result,

        "model": request.model,
        "repeats": request.repeats,

        "mutation_count": len(mutations),
        "experiment_count": len(experiments),

        "planned_model_calls": (
            len(experiments) * request.repeats
        ),

        "experiments": experiments,

        "evidence": [],

        "reconstructed_prompt": None,

        "message": (
            "Investigation prepared successfully. "
            "Model replay is required before drawing conclusions."
        )
    }

from app.replay import execute_investigation


@app.post("/api/investigate/run")
def run_investigation(request: InvestigationRequest):
    plan = prepare_investigation(request)
    return execute_investigation(plan)



from app.advanced import router as advanced_router
app.include_router(advanced_router)

from app.prediction import router as prediction_router
app.include_router(prediction_router)

from app.genome import router as genome_router
app.include_router(genome_router)

from app.arena import router as arena_router
app.include_router(arena_router)

from app.research import router as research_router
app.include_router(research_router)


from app.benchmark import router as benchmark_router
app.include_router(benchmark_router)


from app.repair import router as repair_router
app.include_router(repair_router)


from app.interaction import router as interaction_router
app.include_router(interaction_router)


from app.validation import router as validation_router
app.include_router(validation_router)


from app.offline import router as offline_router
app.include_router(offline_router)


from app.access_routes import router as access_router
app.include_router(access_router)


from app.account_routes import router as account_router
app.include_router(account_router)

from app.github_auth import router as github_router
app.include_router(github_router)

from app.afa import router as afa_router
app.include_router(afa_router)


from app.repair_routes import router as advanced_repair_router
app.include_router(advanced_repair_router)
