import os

from pathlib import Path
from dotenv import load_dotenv

load_dotenv(
    Path(__file__).resolve().parents[1] / ".env",
    override=False
)


def integer_setting(name, default, minimum, maximum):

    value = int(os.getenv(name, str(default)))

    if not minimum <= value <= maximum:
        raise ValueError(
            f"Invalid configuration: {name}"
        )

    return value


ENVIRONMENT = os.getenv(
    "AUTOPSY_ENV", "development"
).strip().lower()

if ENVIRONMENT not in (
    "development", "production"
):
    raise ValueError("Invalid AUTOPSY_ENV")

PRODUCTION = ENVIRONMENT == "production"

ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "AUTOPSY_ALLOWED_ORIGINS",
        "" if PRODUCTION else (
            "http://localhost:5173,"
            "http://127.0.0.1:5173"
        )
    ).split(",")
    if origin.strip()
]

if PRODUCTION and not ALLOWED_ORIGINS:
    raise ValueError(
        "Production requires allowed origins."
    )

if "*" in ALLOWED_ORIGINS:
    raise ValueError(
        "Wildcard origins are not permitted."
    )

if PRODUCTION and any(
    not origin.startswith("https://")
    for origin in ALLOWED_ORIGINS
):
    raise ValueError(
        "Production origins must use HTTPS."
    )

MAX_REQUEST_BYTES = integer_setting(
    "AUTOPSY_MAX_REQUEST_BYTES",
    1048576, 16384, 10485760
)

REQUESTS_PER_MINUTE = integer_setting(
    "AUTOPSY_REQUESTS_PER_MINUTE",
    120, 10, 10000
)

EXPERIMENTS_PER_MINUTE = integer_setting(
    "AUTOPSY_EXPERIMENTS_PER_MINUTE",
    5, 1, 100
)

EXPERIMENTS_PER_HOUR = integer_setting(
    "AUTOPSY_EXPERIMENTS_PER_HOUR",
    30, 1, 1000
)

ENABLE_CLOUD_EXPERIMENTS = os.getenv(
    "AUTOPSY_ENABLE_CLOUD",
    "false" if PRODUCTION else "true"
).lower() == "true"

AUTH_REQUESTS_PER_MINUTE = integer_setting(
    "AUTOPSY_AUTH_REQUESTS_PER_MINUTE", 10, 1, 1000
)
