
from flask import Flask, jsonify, request
from contextlib import closing
from datetime import datetime, timezone
from cryptography.exceptions import InvalidTag

from database import init_db, get_connection, add_audit_log
from paper_manager import create_secure_paper, release_paper

app = Flask(__name__)

init_db()

# Local demonstration of trustee approvals
demo_shares = {}


# ==========================================
# HOMEPAGE
# ==========================================

@app.route("/")
def home():
    return """
    <h1>GhostPaper</h1>
    <h2>Secure Examination Ecosystem</h2>
    <p>Developed by Team NoName</p>
    <p>VertechX 14.0 Hackathon 2026</p>
    <p>Server is running successfully.</p>
    """


# ==========================================
# SERVER STATUS
# ==========================================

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
        "mode": "local_demo"
    })


# ==========================================
# CREATE ENCRYPTED QUESTION PAPER
# ==========================================

@app.route("/api/papers/create", methods=["POST"])
def create_paper_api():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Invalid JSON"
        }), 400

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

        # Retain shares only for local demonstration
        demo_shares[paper_id] = shares

        return jsonify({
            "success": True,
            "paper_id": paper_id,
            "status": "LOCKED",
            "trustees": 5,
            "required_approvals": 3
        }), 201

    except (ValueError, TypeError) as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        app.logger.exception("Paper creation failed")

        return jsonify({
            "error": "Paper creation failed"
        }), 500


# ==========================================
# LIST QUESTION PAPERS
# ==========================================

@app.route("/api/papers", methods=["GET"])
def list_papers():

    with closing(get_connection()) as conn:
        rows = conn.execute("""
            SELECT paper_id, centre_id, subject,
                   release_time, status
            FROM papers
        """).fetchall()

    return jsonify({
        "success": True,
        "total": len(rows),
        "papers": [dict(row) for row in rows]
    })


# ==========================================
# SECURE PAPER RELEASE
# ==========================================

@app.route("/api/papers/release", methods=["POST"])
def release_paper_api():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Invalid JSON"
        }), 400

    paper_id = data.get("paper_id")
    trustee_ids = data.get("trustee_ids", [])

    if not isinstance(paper_id, str):
        return jsonify({
            "error": "Invalid paper ID"
        }), 400

    if paper_id not in demo_shares:
        return jsonify({
            "error": "Demo shares unavailable"
        }), 404

    if not isinstance(trustee_ids, list):
        return jsonify({
            "error": "Invalid trustee list"
        }), 400

    if any(
        type(i) is not int or i not in range(1, 6)
        for i in trustee_ids
    ):
        return jsonify({
            "error": "Invalid trustee ID"
        }), 400

    # Remove duplicate trustee approvals
    trustee_ids = sorted(set(trustee_ids))

    if len(trustee_ids) < 3:

        add_audit_log(
            "INSUFFICIENT_TRUSTEES",
            paper_id
        )

        return jsonify({
            "success": False,
            "error": "At least 3 trustees required"
        }), 403

    shares = [
        demo_shares[paper_id][i - 1]
        for i in trustee_ids
    ]

    try:
        paper = release_paper(paper_id, shares)

        return jsonify({
            "success": True,
            "status": "RELEASED",
            "paper": paper
        })

    except PermissionError as error:
        return jsonify({
            "success": False,
            "error": str(error)
        }), 403

    except (ValueError, InvalidTag):
        return jsonify({
            "error": "Paper verification failed"
        }), 400

    except Exception:
        app.logger.exception("Paper release failed")

        return jsonify({
            "error": "Paper release failed"
        }), 500


# ==========================================
# SECURITY AUDIT LOGS
# ==========================================

@app.route("/api/audit-logs", methods=["GET"])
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


# ==========================================
# LEAK INVESTIGATION ENGINE
# ==========================================

@app.route("/api/investigate", methods=["POST"])
def investigate_api():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Invalid JSON"
        }), 400

    leaked_text = data.get("leaked_text", "")

    if not isinstance(leaked_text, str) or not leaked_text.strip():
        return jsonify({
            "error": "Provide leaked questions"
        }), 400

    if len(leaked_text) > 50000:
        return jsonify({
            "error": "Input too large"
        }), 400

    try:
        from investigation_bridge import investigate_leak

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


# ==========================================
# START FLASK SERVER
# ==========================================

if __name__ == "__main__":

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False
    )
