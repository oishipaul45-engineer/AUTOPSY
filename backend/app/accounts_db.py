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



DATABASE = DATA_DIR / "autopsy_accounts.db"


@contextmanager
def sqlite_account_db():

    DATA_DIR.mkdir(parents=True, exist_ok=True)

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


# PostgreSQL support for serverless deployment.

class PostgresConnection:

    def __init__(self, connection):
        self.connection = connection

    def execute(self, sql, params=()):

        statement = sql.strip()
        normalized = statement.upper()

        if normalized == "BEGIN IMMEDIATE":
            return self.connection.execute(
                "SELECT pg_advisory_xact_lock(72640123)"
            )

        if normalized.startswith("PRAGMA TABLE_INFO"):
            if normalized != "PRAGMA TABLE_INFO(GITHUB_FLOWS)":
                raise ValueError("Unsupported schema inspection")

            return self.connection.execute(
                """
                SELECT column_name AS name
                FROM information_schema.columns
                WHERE table_schema = current_schema()
                AND table_name = 'github_flows'
                """
            )

        if normalized.startswith(("CREATE TABLE", "CREATE INDEX", "ALTER TABLE")):
            self.connection.execute(
                "SELECT pg_advisory_xact_lock(72640123)"
            )

        if normalized.startswith("INSERT OR IGNORE"):
            statement = statement.replace(
                "INSERT OR IGNORE", "INSERT", 1
            ).rstrip(";") + " ON CONFLICT DO NOTHING"

        import psycopg

        try:
            return self.connection.execute(
                statement.replace("?", "%s"),
                params
            )
        except psycopg.IntegrityError as error:
            raise sqlite3.IntegrityError(
                "Database integrity constraint failed"
            ) from error

    def commit(self):
        self.connection.commit()

    def rollback(self):
        self.connection.rollback()


@contextmanager
def account_db():

    url = os.getenv("DATABASE_URL", "").strip()

    production = (
        os.getenv("AUTOPSY_ENV", "").lower() == "production"
        or os.getenv("VERCEL") == "1"
    )

    if not url:

        if production:
            raise RuntimeError("DATABASE_URL is required")

        with sqlite_account_db() as conn:
            yield conn

        return

    import psycopg
    from psycopg.rows import dict_row

    with psycopg.connect(
        url,
        row_factory=dict_row,
        connect_timeout=10
    ) as connection:

        conn = PostgresConnection(connection)

        try:

            conn.execute("BEGIN IMMEDIATE")

            for statement in POSTGRES_SCHEMA:
                conn.execute(statement)

            conn.commit()

            yield conn

            conn.commit()

        except Exception:
            conn.rollback()
            raise


POSTGRES_SCHEMA = ["CREATE TABLE IF NOT EXISTS users (\n                id TEXT PRIMARY KEY,\n                name TEXT NOT NULL,\n                email TEXT NOT NULL UNIQUE,\n                password_hash TEXT NOT NULL,\n                role TEXT NOT NULL DEFAULT 'member',\n                created_at TEXT NOT NULL,\n                active INTEGER NOT NULL DEFAULT 1\n            )", 'CREATE TABLE IF NOT EXISTS sessions (\n                token_hash TEXT PRIMARY KEY,\n                user_id TEXT NOT NULL,\n                expires_at INTEGER NOT NULL,\n                FOREIGN KEY(user_id)\n                    REFERENCES users(id)\n                    ON DELETE CASCADE\n            )', 'CREATE INDEX IF NOT EXISTS\n            sessions_user_index\n            ON sessions(user_id)', 'CREATE TABLE IF NOT EXISTS usage (\n                user_id TEXT NOT NULL,\n                day TEXT NOT NULL,\n                experiments INTEGER NOT NULL DEFAULT 0,\n                PRIMARY KEY(user_id, day),\n                FOREIGN KEY(user_id)\n                    REFERENCES users(id)\n                    ON DELETE CASCADE\n            )']
