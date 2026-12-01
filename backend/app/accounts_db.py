import os
import sqlite3

from pathlib import Path
from contextlib import contextmanager


DATA_DIR = Path(
    os.getenv(
        "AUTOPSY_DATA_DIR",
        str(Path(__file__).resolve().parents[1])
    )
)

DATA_DIR.mkdir(parents=True, exist_ok=True)

DATABASE = DATA_DIR / "autopsy_accounts.db"


@contextmanager
def account_db():

    conn = sqlite3.connect(
        DATABASE,
        timeout=10
    )

    conn.row_factory = sqlite3.Row

    try:

        conn.execute("PRAGMA foreign_keys = ON")

        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'member',
                created_at TEXT NOT NULL,
                active INTEGER NOT NULL DEFAULT 1
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                expires_at INTEGER NOT NULL,
                FOREIGN KEY(user_id)
                    REFERENCES users(id)
                    ON DELETE CASCADE
            )
        """)

        conn.execute("""
            CREATE INDEX IF NOT EXISTS
            sessions_user_index
            ON sessions(user_id)
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS usage (
                user_id TEXT NOT NULL,
                day TEXT NOT NULL,
                experiments INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY(user_id, day),
                FOREIGN KEY(user_id)
                    REFERENCES users(id)
                    ON DELETE CASCADE
            )
        """)

        conn.commit()

        yield conn

        conn.commit()

    except Exception:

        conn.rollback()
        raise

    finally:

        conn.close()
