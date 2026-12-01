import json

from time import perf_counter
from datetime import datetime, timezone
from uuid import uuid4

from app.hybrid import extract_constraints, validate_output
from app.local_repair import try_local_repair
from app.repair import (
    RepairRequest,
    repair_conflicts,
    verified,
    violations,
    generate_repair,
    REPAIR_LOCK
)
from app.repair_lite import compact_instruction
from app.replay import get_client, MODEL
from app.benchmark import generate


SIMPLE_TYPES = {
    "word",
    "character",
    "required_phrase",
    "prohibited_phrase"
}
