# Leak investigation module (Member 3)

    pip install -r requirements.txt
    python -m pytest
    python -m investigation.evaluate 200     # accuracy on simulated leaks
    python -m investigation.mockdata         # writes mock data/*.json

Use from the backend:

    from investigation.service import Investigator
    inv = Investigator.from_folder("data")   # once, at startup
    report = inv.investigate(leaked_text)    # one question per line

Real data format: questions.json = [{"id","text","topic","setter"}], assignments.json = {"paper_id": ["question_id", ...]}

Limits: tested on artificial text only; paraphrased or translated questions will not match well.
A matched paper points to a centre, not to a person. Re-tune thresholds with real questions.
