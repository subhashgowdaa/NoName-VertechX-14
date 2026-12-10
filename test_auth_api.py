from getpass import getpass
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


status, result = call("/api/auth/status")

assert status == 200
assert result["hasRegisteredUsers"] is True

print("SUCCESS: Registered accounts detected")


status, result = call("/api/auth/me")

assert status == 401

print("SUCCESS: Unauthenticated access blocked")


status, result = call(
    "/api/auth/login",
    "POST",
    {
        "email": "admin@ghostpaper.test",
        "password": "invalid-test-password"
    }
)

assert status == 401

print("SUCCESS: Incorrect password rejected")


password = getpass("Enter your administrator password: ")

status, result = call(
    "/api/auth/login",
    "POST",
    {
        "email": "admin@ghostpaper.test",
        "password": password
    }
)

del password

assert status == 200, result.get("error")
assert result["user"]["role"] == "admin"

token = result["token"]

print("SUCCESS: Administrator login verified")


status, result = call(
    "/api/auth/me",
    token=token
)

assert status == 200
assert result["user"]["role"] == "admin"

print("SUCCESS: Session token verified")


status, result = call(
    "/api/auth/logout",
    "POST",
    token=token
)

assert status == 200

print("SUCCESS: Logout verified")


status, result = call(
    "/api/auth/me",
    token=token
)

assert status == 401

print("SUCCESS: Revoked session rejected")

print("\nALL AUTHENTICATION TESTS PASSED")
