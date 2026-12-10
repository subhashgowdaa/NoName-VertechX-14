
import os
import base64
import hashlib
import hmac
import secrets
import re
from pathlib import Path

BASE = Path(__file__).resolve().parent
KEY_FILE = BASE / "keys" / "offline_signing.key"

MAX_PAYLOAD_BYTES = 200


def signing_key():

    # Cloud signing key
    if os.getenv("DATABASE_URL"):
        cloud_key = os.getenv("GHOSTPAPER_OFFLINE_KEY")

        if not cloud_key:
            raise RuntimeError(
                "GHOSTPAPER_OFFLINE_KEY is not configured."
            )

        key = base64.b64decode(
            cloud_key.encode("ascii"),
            altchars=b"-_",
            validate=True
        )

        if len(key) != 32:
            raise ValueError("Invalid cloud signing key")

        return key

    # Local signing key
    KEY_FILE.parent.mkdir(parents=True, exist_ok=True)

    if not KEY_FILE.exists():
        try:
            with KEY_FILE.open("xb") as file:
                file.write(secrets.token_bytes(32))
        except FileExistsError:
            pass

    key = KEY_FILE.read_bytes()

    if len(key) != 32:
        raise ValueError("Invalid signing key")

    return key


def signature(payload):
    digest = hmac.new(
        signing_key(),
        payload.encode("utf-8"),
        hashlib.sha256
    ).digest()

    return base64.urlsafe_b64encode(
        digest
    ).decode("ascii").rstrip("=")


def create_offline_token(paper_id, centre_id):

    if not re.fullmatch(r"GP-[a-f0-9]{12}", paper_id):
        raise ValueError("Invalid paper ID")

    if not re.fullmatch(r"C[0-9]{3}", centre_id):
        raise ValueError("Invalid centre ID")

    payload = f"GP1|{paper_id}|{centre_id}"

    token = f"{payload}|{signature(payload)}"

    size = len(token.encode("utf-8"))

    if size > MAX_PAYLOAD_BYTES:
        raise ValueError("Payload exceeds 200 bytes")

    return {
        "token": token,
        "total_bytes": size,
        "max_bytes": MAX_PAYLOAD_BYTES,
        "within_budget": True
    }


def verify_offline_token(token, paper_id, centre_id):

    if not isinstance(token, str):
        return False

    if len(token.encode("utf-8")) > MAX_PAYLOAD_BYTES:
        return False

    parts = token.split("|")

    if len(parts) != 4:
        return False

    version, token_paper, token_centre, supplied = parts

    if version != "GP1":
        return False

    if token_paper != paper_id:
        return False

    if token_centre != centre_id:
        return False

    payload = "|".join(parts[:3])

    return hmac.compare_digest(
        signature(payload),
        supplied
    )


if __name__ == "__main__":

    paper_id = "GP-5228e67bc129"
    centre_id = "C001"

    result = create_offline_token(paper_id, centre_id)
    token = result["token"]

    assert result["total_bytes"] <= 200
    print("PASS: Payload within 200 bytes")

    assert verify_offline_token(
        token, paper_id, centre_id
    )
    print("PASS: Valid signature accepted")

    assert not verify_offline_token(
        token, paper_id, "C002"
    )
    print("PASS: Wrong centre rejected")

    assert not verify_offline_token(
        token, "GP-000000000000", centre_id
    )
    print("PASS: Wrong paper rejected")

    replacement = "A" if token[-1] != "A" else "B"
    modified = token[:-1] + replacement

    assert not verify_offline_token(
        modified, paper_id, centre_id
    )
    print("PASS: Modified token rejected")

    print("Payload size:", result["total_bytes"], "bytes")

    print("\nALL OFFLINE TOKEN TESTS PASSED")
