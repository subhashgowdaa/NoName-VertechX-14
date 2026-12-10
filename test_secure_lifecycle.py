from getpass import getpass
from datetime import datetime, timezone, timedelta
import json
from urllib.request import Request, urlopen
from urllib.error import HTTPError

BASE = "http://localhost:3000"

def call(path, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}

    if token:
        headers["Authorization"] = f"Bearer {token}"

    body = json.dumps(data).encode() if data is not None else None

    req = Request(
        BASE + path,
        data=body,
        headers=headers,
        method=method
    )

    try:
        with urlopen(req, timeout=30) as response:
            return response.status, json.loads(response.read())
    except HTTPError as error:
        return error.code, json.loads(error.read())


tokens = []

def login(email, role):
    password = getpass(f"Password for {email}: ")

    status, result = call(
        "/api/auth/login",
        "POST",
        {"email": email, "password": password}
    )

    assert status == 200, "Login failed"
    assert result["user"]["role"] == role

    token = result["token"]
    tokens.append(token)
    return token


def create_paper(admin, centre_id, delay):

    status, result = call(
        "/api/papers/create-generated",
        "POST",
        {
            "generated_paper_id": "P001",
            "centre_id": centre_id,
            "subject": "Secure Lifecycle Test",
            "release_time": (
                datetime.now(timezone.utc)
                + timedelta(minutes=delay)
            ).isoformat()
        },
        admin
    )

    assert status == 201, result
    return result["paper_id"]


def retrieve(paper_id, token=None):
    return call(
        "/api/papers/release",
        "POST",
        {"paper_id": paper_id},
        token
    )


try:
    admin = login("admin@ghostpaper.test", "admin")
    centre = login("centre1@ghostpaper.test", "centre")

    trustees = [
        login(f"trustee{i}@ghostpaper.test", "trustee")
        for i in range(1, 4)
    ]

    ready = create_paper(admin, "C001", -1)
    future = create_paper(admin, "C001", 60)
    other = create_paper(admin, "C002", -1)

    print("PASS: Three encrypted test papers created")

    status, result = retrieve(ready)
    assert status == 401
    print("PASS: Unauthenticated retrieval blocked")

    status, result = retrieve(ready, admin)
    assert status == 403
    print("PASS: Administrator retrieval blocked")

    status, result = retrieve(ready, trustees[0])
    assert status == 403
    print("PASS: Trustee retrieval blocked")

    status, result = retrieve(other, centre)
    assert status == 403
    print("PASS: Wrong centre retrieval blocked")

    status, result = call(
        "/api/papers/release",
        "POST",
        {
            "paper_id": ready,
            "trustee_ids": [1, 2, 3]
        },
        centre
    )

    assert status == 400
    print("PASS: Manual trustee selection blocked")

    for i, token in enumerate(trustees, 1):

        for paper_id in [ready, future]:

            status, result = call(
                "/api/papers/approve",
                "POST",
                {"paper_id": paper_id},
                token
            )

            assert status == 200, result

        if i < 3:
            status, result = retrieve(ready, centre)
            assert status == 403
            print(f"PASS: Retrieval blocked with {i} approval(s)")

    status, result = retrieve(future, centre)
    assert status == 403
    assert "time" in result["error"].lower()

    print("PASS: Early retrieval blocked despite 3 approvals")

    status, result = retrieve(ready, centre)

    assert status == 200, result
    assert result["status"] == "RELEASED"
    assert result["approval_count"] == 3
    assert result["paper"]["centre_id"] == "C001"
    assert len(result["paper"]["questions"]) == 90

    print("PASS: Assigned centre successfully retrieved paper")
    print("PASS: All 90 questions decrypted")

    from generator_bridge import get_generated_paper

    expected = get_generated_paper("P001")["questions"]

    assert result["paper"]["questions"] == expected

    print("PASS: Decrypted questions match original paper exactly")

    print("\nALL SECURE LIFECYCLE TESTS PASSED")

finally:
    for token in tokens:
        call("/api/auth/logout", "POST", token=token)
