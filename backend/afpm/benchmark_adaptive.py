import argparse
import json

from pathlib import Path
from datetime import datetime, timezone

from app.repair import RepairRequest
from app.repair_adaptive import run_adaptive


CASES = [
    (
        "WORD-01",
        "Explain AI in exactly 10 words.",
        "AI helps computers learn patterns from data.",
        "lite"
    ),
    (
        "CHAR-01",
        "Describe databases in at most 60 characters.",
        "Databases are organized collections of information that allow applications to store, manage and retrieve data efficiently.",
        "lite"
    ),
    (
        "PHRASE-01",
        'Explain machine learning. Must include "training data".',
        "Machine learning allows computers to recognize patterns and improve predictions using examples.",
        "lite"
    ),
    (
        "PHRASE-02",
        'Explain electric vehicles. Do not include "petrol".',
        "Electric vehicles use batteries instead of petrol to power their motors.",
        "lite"
    ),
    (
        "JSON-01",
        "Return only valid JSON.",
        '```json\n{"status":"online","version":"2.0"}\n```',
        "local"
    ),
    (
        "MULTI-01",
        'Explain solar energy in exactly 15 words. Must include "sunlight". Do not include "coal".',
        "Solar energy provides renewable electricity and reduces dependence on coal.",
        "full"
    )
]
