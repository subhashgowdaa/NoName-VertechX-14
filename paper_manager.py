import uuid
from datetime import datetime, timezone, timedelta
from contextlib import closing

from database import init_db, get_connection, add_audit_log
from security import generate_key, encrypt_paper, decrypt_paper
from trustee import split_key, reconstruct_key
from share_storage import encrypt_share


def create_secure_paper(centre_id, subject, questions, release_time):

    release = datetime.fromisoformat(release_time)

    if release.tzinfo is None:
        raise ValueError("Release time must include timezone.")

    paper_id = "GP-" + uuid.uuid4().hex[:12]

    paper = {
        "paper_id": paper_id,
        "centre_id": centre_id,
        "subject": subject,
        "questions": questions
    }

    key = generate_key()
    encrypted = encrypt_paper(paper, key)
    shares = split_key(key)

    with closing(get_connection()) as conn:
        with conn:
            conn.execute("""
                INSERT INTO papers
                (paper_id, centre_id, subject, nonce,
                 ciphertext, release_time, status)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (
                paper_id,
                centre_id,
                subject,
                encrypted["nonce"],
                encrypted["ciphertext"],
                release.astimezone(timezone.utc).isoformat(),
                "LOCKED"
            ))


            for share in shares:
                protected_share = encrypt_share({
                    "paper_id": paper_id,
                    **share
                })

                conn.execute("""
                    INSERT INTO trustee_shares
                    (paper_id, trustee_id,
                     encrypted_share, created_at)
                    VALUES (?, ?, ?, ?)
                """, (
                    paper_id,
                    share["trustee_id"],
                    protected_share,
                    datetime.now(timezone.utc).isoformat()
                ))

    add_audit_log("PAPER_CREATED", paper_id)

    return paper_id, shares


def release_paper(paper_id, shares):

    with closing(get_connection()) as conn:
        paper = conn.execute(
            "SELECT * FROM papers WHERE paper_id = ?",
            (paper_id,)
        ).fetchone()

    if paper is None:
        raise ValueError("Paper not found.")

    release_time = datetime.fromisoformat(
        paper["release_time"]
    )

    if datetime.now(timezone.utc) < release_time:
        add_audit_log("EARLY_RELEASE_DENIED", paper_id)
        raise PermissionError(
            "Access denied: Examination time not reached."
        )

    try:
        key = reconstruct_key(shares)

        decrypted = decrypt_paper({
            "nonce": paper["nonce"],
            "ciphertext": paper["ciphertext"]
        }, key)

    except Exception:
        add_audit_log("DECRYPTION_DENIED", paper_id)
        raise

    with closing(get_connection()) as conn:
        with conn:
            conn.execute("""
                UPDATE papers SET status = 'RELEASED'
                WHERE paper_id = ?
            """, (paper_id,))

    add_audit_log("PAPER_RELEASED", paper_id)

    return decrypted


if __name__ == "__main__":

    init_db()

    questions = [
        "Explain computer networks.",
        "Define operating system.",
        "Explain database normalization."
    ]

    future_time = (
        datetime.now(timezone.utc) + timedelta(hours=1)
    ).isoformat()

    paper_id, shares = create_secure_paper(
        "C001",
        "Computer Science",
        questions,
        future_time
    )

    print("Encrypted paper stored:", paper_id)

    print("\nTEST 1: Release before examination time")

    try:
        release_paper(paper_id, shares[:3])
    except PermissionError as error:
        print(error)
    else:
        raise AssertionError("Early release test failed.")

    past_time = (
        datetime.now(timezone.utc) - timedelta(minutes=1)
    ).isoformat()

    paper_id, shares = create_secure_paper(
        "C002",
        "Computer Science",
        questions,
        past_time
    )

    print("\nTEST 2: Release using only two trustees")

    try:
        release_paper(paper_id, shares[:2])
    except PermissionError as error:
        print(error)
    else:
        raise AssertionError("Threshold test failed.")

    print("\nTEST 3: Release using three trustees")

    result = release_paper(paper_id, shares[:3])

    assert result["questions"] == questions

    print("Paper released successfully.")
    print(result)

    print("\nSUCCESS: Secure paper release verified.")