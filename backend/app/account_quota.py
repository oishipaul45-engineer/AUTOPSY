import os

from datetime import datetime, timezone

from app.accounts_db import account_db


DAILY_LIMIT = int(
    os.getenv("AUTOPSY_USER_DAILY_LIMIT", "5")
)

if not 1 <= DAILY_LIMIT <= 100:
    raise ValueError("Invalid daily experiment limit")


def today():

    return datetime.now(timezone.utc).date().isoformat()


def usage_status(user_id):

    with account_db() as conn:

        row = conn.execute(
            """
            SELECT experiments FROM usage
            WHERE user_id = ? AND day = ?
            """,
            (user_id, today())
        ).fetchone()

    used = row["experiments"] if row else 0

    return {
        "used": used,
        "limit": DAILY_LIMIT,
        "remaining": max(0, DAILY_LIMIT - used),
        "reset_timezone": "UTC"
    }


def consume_experiment(user_id):

    day = today()

    with account_db() as conn:

        conn.execute("BEGIN IMMEDIATE")

        conn.execute(
            """
            INSERT OR IGNORE INTO usage
            (user_id, day, experiments)
            VALUES (?, ?, 0)
            """,
            (user_id, day)
        )

        result = conn.execute(
            """
            UPDATE usage
            SET experiments = experiments + 1
            WHERE user_id = ?
              AND day = ?
              AND experiments < ?
            """,
            (user_id, day, DAILY_LIMIT)
        )

        return result.rowcount == 1
