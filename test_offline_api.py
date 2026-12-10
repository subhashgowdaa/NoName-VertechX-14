import json
from getpass import getpass
from urllib.request import Request, urlopen
from urllib.error import HTTPError

BASE = "http://localhost:3000"
PAPER_ID = "GP-5228e67bc129"


def call(path, data, token=None):

    headers = {"Content-Type": "application/json"}

    if token:
        headers["Authorization"] = f"Bearer {token}"

    request = Request(
        BASE + path,
        data=json.dumps(data).encode(),
        headers=headers,
        method="POST"
    )

    try:
        with urlopen(request, timeout=30) as response:
            return response.status, json.loads(response.read())

    except HTTPError as error:
        return error.code, json.loads(error.read())


tokens = []

try:

    status, result = call(
        "/api/offline/issue",
        {"paper_id": PAPER_ID}
    )

    assert status == 401
    print("PASS: Unauthenticated request blocked")

    for email in [
        "admin@ghostpaper.test",
        "trustee1@ghostpaper.test",
        "centre1@ghostpaper.test"
    ]:

        password = getpass(f"Password for {email}: ")

        status, result = call(
            "/api/auth/login",
            {"email": email, "password": password}
        )

        del password

        assert status == 200, result

        tokens.append(result["token"])

    admin, trustee, centre = tokens

    for role, token in [
        ("Administrator", admin),
        ("Trustee", trustee)
    ]:

        status, result = call(
            "/api/offline/issue",
            {"paper_id": PAPER_ID},
            token
        )

        assert status == 403
        print(f"PASS: {role} token issuance blocked")

    status, result = call(
        "/api/offline/issue",
        {"paper_id": PAPER_ID},
        centre
    )

    assert status == 200, result
    assert result["total_bytes"] <= 200
    assert result["centre_id"] == "C001"

    offline_token = result["token"]

    print("PASS: Assigned centre received token")
    print("Payload size:", result["total_bytes"], "bytes")

    status, result = call(
        "/api/offline/verify",
        {
            "paper_id": PAPER_ID,
            "token": offline_token
        },
        centre
    )

    assert status == 200, result
    assert result["valid"] is True

    print("PASS: Valid authorization verified")

    replacement = "A" if offline_token[-1] != "A" else "B"

    modified = offline_token[:-1] + replacement

    status, result = call(
        "/api/offline/verify",
        {
            "paper_id": PAPER_ID,
            "token": modified
        },
        centre
    )

    assert status == 403

    print("PASS: Modified token rejected")

    status, result = call(
        "/api/offline/verify",
        {
            "paper_id": "GP-000000000000",
            "token": offline_token
        },
        centre
    )

    assert status == 403

    print("PASS: Token reuse for another paper blocked")

    print("\nALL OFFLINE API TESTS PASSED")

finally:

    for token in tokens:
        call("/api/auth/logout", {}, token)
