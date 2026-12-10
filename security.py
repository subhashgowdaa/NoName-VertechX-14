import os
import json
import base64
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def generate_key():
    return AESGCM.generate_key(bit_length=256)


def encrypt_paper(paper, key):
    aes = AESGCM(key)
    nonce = os.urandom(12)

    plaintext = json.dumps(paper).encode("utf-8")
    ciphertext = aes.encrypt(nonce, plaintext, None)

    return {
        "nonce": base64.b64encode(nonce).decode(),
        "ciphertext": base64.b64encode(ciphertext).decode()
    }


def decrypt_paper(encrypted_paper, key):
    aes = AESGCM(key)

    nonce = base64.b64decode(encrypted_paper["nonce"])
    ciphertext = base64.b64decode(
        encrypted_paper["ciphertext"]
    )

    plaintext = aes.decrypt(nonce, ciphertext, None)

    return json.loads(plaintext.decode("utf-8"))


if __name__ == "__main__":

    sample_paper = {
        "paper_id": "GP001",
        "centre_id": "C001",
        "subject": "Computer Science",
        "questions": [
            "Explain computer networks.",
            "Define operating system.",
            "Explain database normalization."
        ]
    }

    key = generate_key()

    print("AES-256 key generated successfully")

    encrypted = encrypt_paper(sample_paper, key)

    print("\nEncrypted Paper:")
    print(encrypted)

    decrypted = decrypt_paper(encrypted, key)

    print("\nDecrypted Paper:")
    print(json.dumps(decrypted, indent=4))

    assert decrypted == sample_paper

    print("\nSUCCESS: Encryption and decryption verified.")