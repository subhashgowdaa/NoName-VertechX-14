
import os
import json
from pathlib import Path
from cryptography.fernet import Fernet

BASE = Path(__file__).resolve().parent
KEY_DIR = BASE / "keys"
KEY_FILE = KEY_DIR / "share_storage.key"


def initialize_storage_key():

    # Cloud encryption key
    if os.getenv("DATABASE_URL"):
        cloud_key = os.getenv("GHOSTPAPER_SHARE_KEY")

        if not cloud_key:
            raise RuntimeError(
                "GHOSTPAPER_SHARE_KEY is not configured."
            )

        return Fernet(cloud_key.encode("ascii"))

    # Local encryption key
    KEY_DIR.mkdir(parents=True, exist_ok=True)

    if not KEY_FILE.exists():
        try:
            with KEY_FILE.open("xb") as file:
                file.write(Fernet.generate_key())
        except FileExistsError:
            pass

    return Fernet(KEY_FILE.read_bytes())


def encrypt_share(share):
    cipher = initialize_storage_key()
    payload = json.dumps(share).encode("utf-8")
    return cipher.encrypt(payload).decode("ascii")


def decrypt_share(encrypted_share):
    cipher = initialize_storage_key()
    payload = cipher.decrypt(
        encrypted_share.encode("ascii")
    )
    return json.loads(payload.decode("utf-8"))


if __name__ == "__main__":
    sample = {
        "trustee_id": 1,
        "share_a": "sample_a",
        "share_b": "sample_b"
    }

    encrypted = encrypt_share(sample)
    recovered = decrypt_share(encrypted)

    assert recovered == sample
    assert encrypted != json.dumps(sample)

    print("SUCCESS: Persistent storage key initialized")
    print("SUCCESS: Trustee share encryption verified")
    print("SUCCESS: Trustee share decryption verified")
