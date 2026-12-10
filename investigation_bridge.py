import json
import sys
from pathlib import Path
from functools import lru_cache

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE / "trail 2"))

from investigation.service import Investigator

@lru_cache(maxsize=1)
def get_investigator():
    folder = BASE / "paper_generation"

    bank = json.loads(
        (folder / "question_bank.json").read_text(encoding="utf-8")
    )

    manifest = json.loads(
        (folder / "papers_manifest.json").read_text(encoding="utf-8")
    )

    questions = [
        {
            "id": q["qid"],
            "text": q["text"],
            "topic": q["topic"],
            "setter": str(q["setter_id"])
        }
        for q in bank
    ]

    assignments = {
        p["paper_id"]: p["question_ids"]
        for p in manifest["papers"]
    }

    return Investigator(questions, assignments)

def investigate_leak(leaked_text):
    return get_investigator().investigate(leaked_text)
