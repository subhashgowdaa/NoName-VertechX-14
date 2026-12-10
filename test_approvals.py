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


try:
    admin = login("admin@ghostpaper.test", "admin")

    status, result = call(
        "/api/papers/create-generated",
        "POST",
        {
            "generated_paper_id": "P001",
            "centre_id": "C001",
            "subject": "Authenticated Approval Test",
            "release_time": (
                datetime.now(timezone.utc)
                + timedelta(minutes=10)
            ).isoformat()
        },
        admin
    )

    assert status == 201, result

    paper_id = result["paper_id"]

    print("SUCCESS: Encrypted test paper created")
    print("Paper ID:", paper_id)

    status, result = call(
        "/api/papers/approve",
        "POST",
        {"paper_id": paper_id}
    )

    assert status == 401
    print("PASS: Unauthenticated approval blocked")

    status, result = call(
        "/api/papers/approve",
        "POST",
        {"paper_id": paper_id},
        admin
    )

    assert status == 403
    print("PASS: Administrator approval blocked")

    for i in range(1, 4):

        token = login(
            f"trustee{i}@ghostpaper.test",
            "trustee"
        )

        status, result = call(
            "/api/papers/approve",
            "POST",
            {
                "paper_id": paper_id,
                "trustee_id": 5
            },
            token
        )

        assert status == 200, result
        assert result["trustee_id"] == i
        assert result["approvals"] == i
        assert result["threshold_reached"] == (i >= 3)

        print(f"PASS: Trustee {i} approved")
        print(f"Approval count: {i}/3")

        status, result = call(
            "/api/papers/approve",
            "POST",
            {"paper_id": paper_id},
            token
        )

        assert status == 409

        print(f"PASS: Trustee {i} duplicate blocked")

    status, result = call(
        f"/api/papers/{paper_id}/approvals",
        token=admin
    )

    assert status == 200
    assert result["approval_count"] == 3
    assert result["threshold_reached"] is True
    assert result["status"] == "LOCKED"

    assert [
        row["trustee_id"]
        for row in result["approvals"]
    ] == [1, 2, 3]

    print("PASS: Three unique approvals verified")
    print("PASS: Paper remains locked")
    print("PASS: Approval identities verified")

    print("\nALL TRUSTEE APPROVAL TESTS PASSED")

finally:
    for token in tokens:
        call("/api/auth/logout", "POST", token=token)
