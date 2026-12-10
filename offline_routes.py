from contextlib import closing
from datetime import datetime, timezone

from flask import Blueprint, request, jsonify, g

from database import get_connection, add_audit_log
from auth_routes import require_roles
from offline import create_offline_token, verify_offline_token

offline_bp = Blueprint("offline", __name__)


def check_eligibility(paper_id, centre_id):

    with closing(get_connection()) as conn:

        paper = conn.execute(
            """
            SELECT paper_id, centre_id, release_time, status
            FROM papers
            WHERE paper_id = ?
            """,
            (paper_id,)
        ).fetchone()

        if paper is None:
            return "Paper not found", 404

        if paper["centre_id"] != centre_id:
            return "Access denied", 403

        count = conn.execute(
            """
            SELECT COUNT(*)
            FROM approvals
            WHERE paper_id = ?
            """,
            (paper_id,)
        ).fetchone()[0]

    if count < 3:
        return "At least 3 trustee approvals required", 403

    release_time = datetime.fromisoformat(
        paper["release_time"]
    )

    if datetime.now(timezone.utc) < release_time:
        return "Examination time not reached", 403

    return None, 200


@offline_bp.route("/api/offline/issue", methods=["POST"])
@require_roles("centre")
def issue_offline_token():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON"}), 400

    paper_id = data.get("paper_id")
    centre_id = g.current_user["centre_id"]

    if not isinstance(paper_id, str) or not paper_id:
        return jsonify({"error": "Invalid paper ID"}), 400

    error, status = check_eligibility(
        paper_id, centre_id
    )

    if error:
        add_audit_log(
            "OFFLINE_ISSUE_DENIED",
            f"{paper_id} | {centre_id} | {error}"
        )
        return jsonify({"error": error}), status

    result = create_offline_token(
        paper_id, centre_id
    )

    add_audit_log(
        "OFFLINE_TOKEN_ISSUED",
        f"{paper_id} | {centre_id}"
    )

    response = jsonify({
        "success": True,
        "paper_id": paper_id,
        "centre_id": centre_id,
        **result
    })

    response.headers["Cache-Control"] = "no-store"

    return response


@offline_bp.route("/api/offline/verify", methods=["POST"])
@require_roles("centre")
def verify_token_api():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON"}), 400

    paper_id = data.get("paper_id")
    token = data.get("token")
    centre_id = g.current_user["centre_id"]

    if not isinstance(paper_id, str) or not paper_id:
        return jsonify({"error": "Invalid paper ID"}), 400

    if not isinstance(token, str) or not token.isascii():
        return jsonify({"error": "Invalid token"}), 400

    if not verify_offline_token(
        token, paper_id, centre_id
    ):
        add_audit_log(
            "OFFLINE_TOKEN_DENIED",
            f"{paper_id} | {centre_id}"
        )

        return jsonify({
            "success": False,
            "error": "Invalid authorization token"
        }), 403

    error, status = check_eligibility(
        paper_id, centre_id
    )

    if error:
        return jsonify({"error": error}), status

    add_audit_log(
        "OFFLINE_TOKEN_VERIFIED",
        f"{paper_id} | {centre_id}"
    )

    response = jsonify({
        "success": True,
        "valid": True,
        "paper_id": paper_id,
        "centre_id": centre_id,
        "release_eligible": True
    })

    response.headers["Cache-Control"] = "no-store"

    return response
