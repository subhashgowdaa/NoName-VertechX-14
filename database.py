
import os
import sqlite3
from pathlib import Path
from datetime import datetime, timezone

DB_NAME = Path(__file__).resolve().parent / "ghostpaper.db"


def get_connection():
    database_url = os.getenv("DATABASE_URL")

    # Cloud PostgreSQL database
    if database_url:
        from postgres_adapter import PostgreSQLConnection
        return PostgreSQLConnection(database_url)

    # Local SQLite database
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    conn = get_connection()

    conn.executescript("""
        CREATE TABLE IF NOT EXISTS centres (
            centre_id TEXT PRIMARY KEY,
            centre_name TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS trustees (
            trustee_id INTEGER PRIMARY KEY,
            trustee_name TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS papers (
            paper_id TEXT PRIMARY KEY,
            centre_id TEXT NOT NULL,
            subject TEXT NOT NULL,
            nonce TEXT NOT NULL,
            ciphertext TEXT NOT NULL,
            release_time TEXT NOT NULL,
            status TEXT DEFAULT 'LOCKED',
            FOREIGN KEY (centre_id)
                REFERENCES centres(centre_id)
        );

        CREATE TABLE IF NOT EXISTS approvals (
            paper_id TEXT NOT NULL,
            trustee_id INTEGER NOT NULL,
            approved_at TEXT NOT NULL,
            PRIMARY KEY (paper_id, trustee_id),
            FOREIGN KEY (paper_id)
                REFERENCES papers(paper_id),
            FOREIGN KEY (trustee_id)
                REFERENCES trustees(trustee_id)
        );

        CREATE TABLE IF NOT EXISTS trustee_shares (
            paper_id TEXT NOT NULL,
            trustee_id INTEGER NOT NULL,
            encrypted_share TEXT NOT NULL,
            created_at TEXT NOT NULL,
            PRIMARY KEY (paper_id, trustee_id),
            FOREIGN KEY (paper_id)
                REFERENCES papers(paper_id),
            FOREIGN KEY (trustee_id)
                REFERENCES trustees(trustee_id)
        );

        CREATE TABLE IF NOT EXISTS users (
            user_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL COLLATE NOCASE UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK (
                role IN ('admin', 'trustee', 'centre')
            ),
            trustee_id INTEGER UNIQUE,
            centre_id TEXT,
            created_at TEXT NOT NULL,
            CHECK (
                (role = 'admin' AND trustee_id IS NULL AND centre_id IS NULL)
                OR
                (role = 'trustee' AND trustee_id IS NOT NULL AND centre_id IS NULL)
                OR
                (role = 'centre' AND centre_id IS NOT NULL AND trustee_id IS NULL)
            ),
            FOREIGN KEY (trustee_id)
                REFERENCES trustees(trustee_id),
            FOREIGN KEY (centre_id)
                REFERENCES centres(centre_id)
        );

        CREATE TABLE IF NOT EXISTS auth_sessions (
            token_hash TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            FOREIGN KEY (user_id)
                REFERENCES users(user_id)
                ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            log_id INTEGER PRIMARY KEY AUTOINCREMENT,
            action TEXT NOT NULL,
            details TEXT,
            timestamp TEXT NOT NULL
        );
    """)

    for i in range(1, 501):
        conn.execute(
            """INSERT OR IGNORE INTO centres
               VALUES (?, ?)""",
            (f"C{i:03d}", f"Exam Centre {i}")
        )

    for i in range(1, 6):
        conn.execute(
            """INSERT OR IGNORE INTO trustees
               VALUES (?, ?)""",
            (i, f"Trustee {i}")
        )

    conn.commit()
    conn.close()


def add_audit_log(action, details=""):
    conn = get_connection()

    conn.execute(
        """INSERT INTO audit_logs
           (action, details, timestamp)
           VALUES (?, ?, ?)""",
        (
            action,
            details,
            datetime.now(timezone.utc).isoformat()
        )
    )

    conn.commit()
    conn.close()


if __name__ == "__main__":
    init_db()

    conn = get_connection()

    print("GhostPaper database initialized.")

    if os.getenv("DATABASE_URL"):
        print("Database mode: PostgreSQL (Cloud)")
    else:
        print("Database mode: SQLite (Local)")

    for table in [
        "centres",
        "trustees",
        "papers",
        "approvals",
        "audit_logs"
    ]:
        count = conn.execute(
            f"SELECT COUNT(*) FROM {table}"
        ).fetchone()[0]

        print(f"{table}: {count} records")

    conn.close()

    print("\nSUCCESS: Database created successfully.")
