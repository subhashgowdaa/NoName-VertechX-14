
from flask import Flask, jsonify, request
from contextlib import closing
from datetime import datetime, timezone
from cryptography.exceptions import InvalidTag
from cryptography.fernet import InvalidToken
from share_storage import decrypt_share

from database import init_db, get_connection, add_audit_log
from paper_manager import create_secure_paper, release_paper

app = Flask(__name__)

init_db()

# Homepage
@app.route("/")
def home():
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
        "mode": "local_demo"
    })


# Create encrypted question paper
@app.route("/api/papers/create", methods=["POST"])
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


# Local demonstration of trustee approvals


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
def release_paper_api():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON"}), 400

    paper_id = data.get("paper_id")
    trustee_ids = data.get("trustee_ids", [])

    if not isinstance(paper_id, str):
        return jsonify({"error": "Invalid paper ID"}), 400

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

    trustee_ids = sorted(set(trustee_ids))

    if len(trustee_ids) < 3:
        add_audit_log("INSUFFICIENT_TRUSTEES", paper_id)
        return jsonify({
            "success": False,
            "error": "At least 3 trustees required"
        }), 403

    try:
        shares = load_persistent_shares(
            paper_id, trustee_ids
        )

        paper = release_paper(paper_id, shares)

    except LookupError:
        return jsonify({
            "success": False,
            "error": "Persistent shares unavailable for this paper"
        }), 404

    except InvalidToken:
        add_audit_log("SHARE_VERIFICATION_DENIED", paper_id)
        return jsonify({
            "success": False,
            "error": "Stored share verification failed"
        }), 400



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


    return jsonify({
        "success": True,
        "status": "RELEASED",
        "paper": paper
    })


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


# Leak Investigation API
@app.route("/api/investigate", methods=["POST"])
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


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False
    )
