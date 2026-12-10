from getpass import getpass
import json
from urllib.request import Request, urlopen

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

    with urlopen(req, timeout=30) as response:
        return json.loads(response.read())


tokens = []
results = {}

try:
    for email, role in [
        ("admin@ghostpaper.test", "admin"),
        ("trustee1@ghostpaper.test", "trustee"),
        ("centre1@ghostpaper.test", "centre")
    ]:
        password = getpass(f"Password for {email}: ")

        result = call(
            "/api/auth/login",
            "POST",
            {"email": email, "password": password}
        )

        del password

        assert result["user"]["role"] == role

        token = result["token"]
        tokens.append(token)

        result = call("/api/papers", token=token)
        papers = result["papers"]

        assert result["total"] == len(papers)

        assert all(
            0 <= p["approval_count"] <= 5
            for p in papers
        )

        results[role] = papers

        print(f"PASS: {role.upper()} can list papers")
        print(f"Visible papers: {len(papers)}")

    admin_papers = results["admin"]
    trustee_papers = results["trustee"]
    centre_papers = results["centre"]

    assert any(
        p["centre_id"] != "C001"
        for p in admin_papers
    )

    assert len(centre_papers) > 0

    assert all(
        p["centre_id"] == "C001"
        for p in centre_papers
    )

    assert {
        p["paper_id"] for p in centre_papers
    } == {
        p["paper_id"] for p in admin_papers
        if p["centre_id"] == "C001"
    }

    assert {
        p["paper_id"] for p in admin_papers
    } == {
        p["paper_id"] for p in trustee_papers
    }

    print("PASS: Other centre papers hidden")
    print("PASS: All assigned papers visible")
    print("PASS: Approval counts verified")
    print("PASS: Admin and trustee listing verified")

    print("\nALL CENTRE LISTING TESTS PASSED")

finally:
    for token in tokens:
        call("/api/auth/logout", "POST", token=token)
