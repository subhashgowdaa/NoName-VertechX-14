import json
import hashlib
from pathlib import Path
from functools import lru_cache

BASE = Path(__file__).resolve().parent
FOLDER = BASE / "paper_generation"


@lru_cache(maxsize=1)
def load_generated_data():

    bank = json.loads(
        (FOLDER / "question_bank.json").read_text(
            encoding="utf-8-sig"
        )
    )

    manifest = json.loads(
        (FOLDER / "papers_manifest.json").read_text(
            encoding="utf-8-sig"
        )
    )

    questions = {
        q["qid"]: q["text"]
        for q in bank
    }

    papers = {
        p["paper_id"]: p
        for p in manifest["papers"]
    }

    return questions, papers


def list_generated_papers():

    questions, papers = load_generated_data()

    return [
        {
            "paper_id": p["paper_id"],
            "question_count": len(p["question_ids"]),
            "total_marks": p["total_marks"],
            "sha256": p["sha256"]
        }
        for p in papers.values()
    ]


def get_generated_paper(paper_id):

    questions, papers = load_generated_data()

    if paper_id not in papers:
        raise ValueError("Generated paper not found")

    paper = papers[paper_id]

    payload = json.dumps(
        {
            "paper_id": paper_id,
            "question_ids": paper["question_ids"]
        },
        separators=(",", ":"),
        sort_keys=True
    )

    digest = hashlib.sha256(
        payload.encode("utf-8")
    ).hexdigest()

    if digest != paper["sha256"]:
        raise ValueError("Paper integrity check failed")

    return {
        "paper_id": paper_id,
        "questions": [
            questions[qid]
            for qid in paper["question_ids"]
        ],
        "total_marks": paper["total_marks"],
        "sha256": digest
    }


if __name__ == "__main__":

    questions, papers = load_generated_data()

    print("Question bank:", len(questions))
    print("Generated papers:", len(papers))

    assert len(questions) == 3000
    assert len(papers) == 500

    for paper_id in papers:
        paper = get_generated_paper(paper_id)
        assert len(paper["questions"]) == 90

    print("SUCCESS: All 500 paper digests verified")

    sample = get_generated_paper("P001")

    print("Sample paper:", sample["paper_id"])
    print("Total questions:", len(sample["questions"]))
    print("Total marks:", sample["total_marks"])
    print("SHA-256:", sample["sha256"])

    print("SUCCESS: Generator bridge working")
