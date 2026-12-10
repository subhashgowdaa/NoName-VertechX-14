from flask import Flask, jsonify, request, send_from_directory, abort
from pathlib import Path
import os
from contextlib import closing
from datetime import datetime, timezone
from cryptography.exceptions import InvalidTag
from cryptography.fernet import InvalidToken
from share_storage import decrypt_share

from database import init_db, get_connection, add_audit_log
from paper_manager import create_secure_paper, release_paper

from auth_routes import auth_bp, require_roles

FRONTEND_DIST = Path(__file__).resolve().parent / "frontend" / "dist"
app = Flask(__name__)
app.register_blueprint(auth_bp)
from approval_routes import approval_bp
app.register_blueprint(approval_bp)

init_db()

# Homepage
@app.route("/")
def home():
    if (FRONTEND_DIST / "index.html").is_file():
        return send_from_directory(FRONTEND_DIST, "index.html")
    return """
    <h1>GhostPaper</h1>
    <h2>Secure Examination Ecosystem</h2>
    <p>Developed by Team NoName</p>
    <p>VertechX 14.0 Hackathon 2026</p>
    <p>Server is running successfully.</p>
    """


# Server status
@app.route("/api/status")
def status():
    return jsonify({
        "project": "GhostPaper",
        "team": "NoName",
        "status": "online",
        "centres": 500,
        "question_bank": 3000,
        "trustees": 5,
        "required_approvals": 3,
        "mode": "cloud" if os.getenv("DATABASE_URL") else "local_demo"
    })


# Create encrypted question paper
@app.route("/api/papers/create", methods=["POST"])
@require_roles("admin")
def create_paper_api():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON"}), 400

    required = [
        "centre_id",
        "subject",
        "questions",
        "release_time"
    ]

    for field in required:
        if field not in data:
            return jsonify({
                "error": f"Missing field: {field}"
            }), 400

    if not isinstance(data["questions"], list):
        return jsonify({
            "error": "Questions must be a list"
        }), 400

    if not data["questions"] or not all(
        isinstance(q, str) and q.strip()
        for q in data["questions"]
    ):
        return jsonify({
            "error": "Provide valid questions"
        }), 400

    try:
        paper_id, shares = create_secure_paper(
            data["centre_id"],
            data["subject"],
            data["questions"],
            data["release_time"]
        )


        return jsonify({
            "success": True,
            "paper_id": paper_id,
            "status": "LOCKED",
            "trustees": 5,
            "required_approvals": 3
        }), 201

    except (ValueError, TypeError) as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        app.logger.exception("Paper creation failed")
        return jsonify({
            "error": "Paper creation failed"
        }), 500


# List question papers without exposing content
@app.route("/api/papers")
@require_roles("admin", "trustee", "centre")
def list_papers():
    from flask import g

    user = g.current_user

    query = """
        SELECT
            p.paper_id,
            p.centre_id,
            p.subject,
            p.release_time,
            p.status,
            (
                SELECT COUNT(*)
                FROM approvals a
                WHERE a.paper_id = p.paper_id
            ) AS approval_count
        FROM papers p
    """

    params = ()

    if user["role"] == "centre":
        query += " WHERE p.centre_id = ?"
        params = (user["centre_id"],)

    query += " ORDER BY p.release_time DESC"

    with closing(get_connection()) as conn:
        rows = conn.execute(
            query, params
        ).fetchall()

    response = jsonify({
        "success": True,
        "total": len(rows),
        "papers": [dict(row) for row in rows]
    })

    response.headers["Cache-Control"] = "no-store"

    return response


def load_persistent_shares(paper_id, trustee_ids):
    with closing(get_connection()) as conn:
        rows = conn.execute("""
            SELECT trustee_id, encrypted_share
            FROM trustee_shares
            WHERE paper_id = ?
        """, (paper_id,)).fetchall()

    stored = {
        row["trustee_id"]: row["encrypted_share"]
        for row in rows
    }

    if not all(i in stored for i in trustee_ids):
        raise LookupError("Persistent shares unavailable")

    shares = []

    for trustee_id in trustee_ids:
        share = decrypt_share(stored[trustee_id])

        if (
            share.get("paper_id") != paper_id
            or share.get("trustee_id") != trustee_id
        ):
            raise ValueError("Share identity mismatch")

        shares.append(share)

    return shares



# Release question paper
@app.route("/api/papers/release", methods=["POST"])
@require_roles("centre")
def release_paper_api():
    from flask import g

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON"}), 400

    paper_id = data.get("paper_id")

    if not isinstance(paper_id, str) or not paper_id:
        return jsonify({"error": "Invalid paper ID"}), 400

    if "trustee_ids" in data:
        return jsonify({
            "error": "Manual trustee selection is not permitted"
        }), 400

    centre_id = g.current_user["centre_id"]

    with closing(get_connection()) as conn:

        paper = conn.execute("""
            SELECT centre_id, release_time, status
            FROM papers
            WHERE paper_id = ?
        """, (paper_id,)).fetchone()

        if paper is not None:
            approvals = conn.execute("""
                SELECT trustee_id
                FROM approvals
                WHERE paper_id = ?
                ORDER BY trustee_id
            """, (paper_id,)).fetchall()

    if paper is None:
        return jsonify({"error": "Paper not found"}), 404

    if paper["centre_id"] != centre_id:
        add_audit_log(
            "CENTRE_ACCESS_DENIED",
            f"{paper_id} | {centre_id}"
        )
        return jsonify({"error": "Access denied"}), 403

    trustee_ids = [
        row["trustee_id"] for row in approvals
    ]

    if len(trustee_ids) < 3:
        add_audit_log(
            "INSUFFICIENT_TRUSTEES", paper_id
        )
        return jsonify({
            "success": False,
            "error": "At least 3 authenticated approvals required",
            "approvals": len(trustee_ids)
        }), 403

    release_time = datetime.fromisoformat(
        paper["release_time"]
    )

    if datetime.now(timezone.utc) < release_time:
        add_audit_log(
            "EARLY_RELEASE_DENIED", paper_id
        )
        return jsonify({
            "success": False,
            "error": "Examination time not reached"
        }), 403

    try:
        shares = load_persistent_shares(
            paper_id, trustee_ids
        )

        decrypted = release_paper(
            paper_id, shares
        )

    except LookupError:
        return jsonify({
            "error": "Persistent shares unavailable"
        }), 409

    except PermissionError as error:
        return jsonify({
            "error": str(error)
        }), 403

    except (InvalidToken, InvalidTag, ValueError):
        add_audit_log(
            "PAPER_VERIFICATION_DENIED", paper_id
        )
        return jsonify({
            "error": "Paper verification failed"
        }), 400

    except Exception:
        app.logger.exception("Paper release failed")
        return jsonify({
            "error": "Paper release failed"
        }), 500

    add_audit_log(
        "CENTRE_RETRIEVAL_SUCCESS",
        f"{paper_id} | {centre_id}"
    )

    response = jsonify({
        "success": True,
        "status": "RELEASED",
        "approval_count": len(trustee_ids),
        "paper": decrypted
    })

    response.headers["Cache-Control"] = "no-store"

    return response


@app.route("/api/audit-logs", methods=["GET"])
@require_roles("admin")
def get_audit_logs():
    with closing(get_connection()) as conn:
        rows = conn.execute("""
            SELECT log_id, action, details, timestamp
            FROM audit_logs
            ORDER BY log_id DESC
            LIMIT 100
        """).fetchall()

    return jsonify({
        "success": True,
        "total": len(rows),
        "logs": [dict(row) for row in rows]
    })


# Leak Investigation API
@app.route("/api/investigate", methods=["POST"])
@require_roles("admin")
def investigate_api():
    from investigation_bridge import investigate_leak

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "error": "Invalid JSON"
        }), 400

    leaked_text = data.get("leaked_text", "")

    if not isinstance(leaked_text, str) or not leaked_text.strip():
        return jsonify({
            "success": False,
            "error": "Provide leaked question text"
        }), 400

    try:
        report = investigate_leak(leaked_text)

        add_audit_log(
            "LEAK_INVESTIGATED",
            "Investigation completed"
        )

        return jsonify({
            "success": True,
            "report": report
        })

    except Exception:
        app.logger.exception("Investigation failed")

        return jsonify({
            "success": False,
            "error": "Investigation failed"
        }), 500

# Generated paper catalogue
@app.route("/api/generated-papers", methods=["GET"])
@require_roles("admin")
def generated_papers_api():

    from generator_bridge import list_generated_papers

    try:
        papers = list_generated_papers()

        return jsonify({
            "success": True,
            "total": len(papers),
            "papers": papers
        })

    except Exception:
        app.logger.exception("Generator catalogue failed")
        return jsonify({
            "error": "Generator catalogue unavailable"
        }), 500


# Encrypt a generated examination paper
@app.route("/api/papers/create-generated", methods=["POST"])
@require_roles("admin")
def create_generated_paper_api():

    from generator_bridge import get_generated_paper

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON"}), 400

    required = [
        "generated_paper_id",
        "centre_id",
        "subject",
        "release_time"
    ]

    for field in required:
        if not isinstance(data.get(field), str) or not data[field].strip():
            return jsonify({
                "error": f"Invalid or missing field: {field}"
            }), 400

    try:
        generated = get_generated_paper(
            data["generated_paper_id"]
        )

        paper_id, shares = create_secure_paper(
            data["centre_id"],
            data["subject"],
            generated["questions"],
            data["release_time"]
        )


        add_audit_log(
            "GENERATED_PAPER_ENCRYPTED",
            f'{paper_id} | Source: {generated["paper_id"]}'
        )

        return jsonify({
            "success": True,
            "paper_id": paper_id,
            "generated_paper_id": generated["paper_id"],
            "question_count": len(generated["questions"]),
            "total_marks": generated["total_marks"],
            "sha256": generated["sha256"],
            "status": "LOCKED",
            "trustees": 5,
            "required_approvals": 3
        }), 201

    except (ValueError, TypeError) as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        app.logger.exception("Generated paper encryption failed")
        return jsonify({
            "error": "Generated paper encryption failed"
        }), 500


from offline_routes import offline_bp
app.register_blueprint(offline_bp)


@app.route("/<path:asset_path>")
def frontend_asset(asset_path):
    # Never serve the React frontend for unknown API endpoints.
    if asset_path == "api" or asset_path.startswith("api/"):
        abort(404)
    return send_from_directory(FRONTEND_DIST, asset_path)


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False
    )
