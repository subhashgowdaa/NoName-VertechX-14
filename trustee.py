from Crypto.Protocol.SecretSharing import Shamir
from security import generate_key, encrypt_paper, decrypt_paper


def split_key(key):
    if len(key) != 32:
        raise ValueError("A 256-bit key is required.")

    first_half = key[:16]
    second_half = key[16:]

    shares_a = Shamir.split(3, 5, first_half)
    shares_b = Shamir.split(3, 5, second_half)

    return [
        {
            "trustee_id": i,
            "share_a": a.hex(),
            "share_b": b.hex()
        }
        for (i, a), (_, b) in zip(shares_a, shares_b)
    ]


def reconstruct_key(shares):
    ids = [s["trustee_id"] for s in shares]

    if len(set(ids)) < 3:
        raise PermissionError(
            "Access denied: At least 3 trustees required."
        )

    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate trustee shares.")

    if any(i not in range(1, 6) for i in ids):
        raise ValueError("Invalid trustee ID.")

    selected = shares[:3]

    shares_a = [
        (s["trustee_id"], bytes.fromhex(s["share_a"]))
        for s in selected
    ]

    shares_b = [
        (s["trustee_id"], bytes.fromhex(s["share_b"]))
        for s in selected
    ]

    return Shamir.combine(shares_a) + Shamir.combine(shares_b)


if __name__ == "__main__":
    key = generate_key()
    shares = split_key(key)

    print("5 trustee shares generated successfully.")

    paper = {
        "paper_id": "GP001",
        "questions": [
            "Explain computer networks."
        ]
    }

    encrypted = encrypt_paper(paper, key)

    print("\nTEST 1: Using only 2 trustees")

    try:
        reconstruct_key(shares[:2])
    except PermissionError as error:
        print(error)
    else:
        raise AssertionError("Two-share test failed.")

    print("\nTEST 2: Using 3 trustees")

    recovered_key = reconstruct_key(
        [shares[0], shares[2], shares[4]]
    )

    assert recovered_key == key

    decrypted = decrypt_paper(
        encrypted, recovered_key
    )

    assert decrypted == paper

    print("Key reconstructed successfully.")
    print("Question paper decrypted successfully.")

    print("\nSUCCESS: 3-of-5 secret sharing verified.")