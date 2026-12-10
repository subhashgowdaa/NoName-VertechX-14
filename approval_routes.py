from contextlib import closing
from datetime import datetime, timezone

from flask import Blueprint, jsonify, request, g

from database import get_connection, add_audit_log
from auth_routes import require_roles

approval_bp = Blueprint("approvals", __name__)


@approval_bp.route("/api/papers/approve", methods=["POST"])
@require_roles("trustee")
def approve_paper():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON"}), 400

    paper_id = data.get("paper_id")

    if not isinstance(paper_id, str) or not paper_id:
        return jsonify({"error": "Invalid paper ID"}), 400

    trustee_id = g.current_user["trustee_id"]

    with closing(get_connection()) as conn:
        with conn:

            conn.execute("BEGIN IMMEDIATE")

            paper = conn.execute("""
                SELECT status FROM papers
                WHERE paper_id = ?
            """, (paper_id,)).fetchone()

            if paper is None:
                return jsonify({
                    "error": "Paper not found"
                }), 404

            if paper["status"] != "LOCKED":
                return jsonify({
                    "error": "Paper is not locked"
                }), 409

            share = conn.execute("""
                SELECT trustee_id FROM trustee_shares
                WHERE paper_id = ? AND trustee_id = ?
            """, (paper_id, trustee_id)).fetchone()

            if share is None:
                return jsonify({
                    "error": "Trustee share unavailable"
                }), 409

            result = conn.execute("""
                INSERT OR IGNORE INTO approvals (
                    paper_id, trustee_id, approved_at
                )
                VALUES (?, ?, ?)
            """, (
                paper_id,
                trustee_id,
                datetime.now(timezone.utc).isoformat()
            ))

            if result.rowcount == 0:
                return jsonify({
                    "error": "You have already approved this paper"
                }), 409

            count = conn.execute("""
                SELECT COUNT(*) FROM approvals
                WHERE paper_id = ?
            """, (paper_id,)).fetchone()[0]

    add_audit_log(
        "TRUSTEE_APPROVED",
        f"{paper_id} | Trustee {trustee_id}"
    )

    return jsonify({
        "success": True,
        "paper_id": paper_id,
        "trustee_id": trustee_id,
        "approvals": count,
        "required_approvals": 3,
        "threshold_reached": count >= 3
    })


@approval_bp.route("/api/papers/<paper_id>/approvals")
@require_roles("admin", "trustee", "centre")
def approval_status(paper_id):

    with closing(get_connection()) as conn:

        paper = conn.execute("""
            SELECT centre_id, status FROM papers
            WHERE paper_id = ?
        """, (paper_id,)).fetchone()

        if paper is None:
            return jsonify({
                "error": "Paper not found"
            }), 404

        if (
            g.current_user["role"] == "centre"
            and g.current_user["centre_id"] != paper["centre_id"]
        ):
            return jsonify({
                "error": "Access denied"
            }), 403

        rows = conn.execute("""
            SELECT trustee_id, approved_at
            FROM approvals
            WHERE paper_id = ?
            ORDER BY trustee_id
        """, (paper_id,)).fetchall()

    return jsonify({
        "success": True,
        "paper_id": paper_id,
        "status": paper["status"],
        "approvals": [dict(row) for row in rows],
        "approval_count": len(rows),
        "required_approvals": 3,
        "threshold_reached": len(rows) >= 3
    })
