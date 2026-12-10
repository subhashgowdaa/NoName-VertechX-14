from flask import Flask, jsonify

app = Flask(__name__)


@app.route("/")
def home():
    return """
    <h1>GhostPaper</h1>
    <h2>Secure Examination Ecosystem</h2>
    <p>Developed by Team NoName</p>
    <p>VertechX 14.0 Hackathon 2026</p>
    <p>Server is running successfully.</p>
    """


@app.route("/api/status")
def status():
    return jsonify({
        "project": "GhostPaper",
        "team": "NoName",
        "status": "online",
        "centres": 500,
        "question_bank": 3000,
        "trustees": 5,
        "required_approvals": 3
    })


if __name__ == "__main__":
    app.run(debug=False, port=5000)