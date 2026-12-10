from investigation.mockdata import build
from investigation.service import Investigator

qs, papers, _ = build()
inv = Investigator(qs, papers)
text = {q["id"]: q["text"] for q in qs}

def test_single_paper():
    r = inv.investigate("\n".join(text[i] for i in papers["P007"][:40]))
    assert r["result"] == "single_paper" and r["suspects"][0]["paper_id"] == "P007"

def test_empty_input():
    assert inv.investigate("")["suspects"] == []

def test_modified_fake_and_ranking():
    lines = [text[i] for i in papers["P007"][:20]]
    lines[0] = lines[0].replace(" the ", " a ", 1)
    r = inv.investigate("\n".join(lines + ["zzzz qqqq wwww"]))
    assert r["modified"] == 1 and r["unmatched"] == 1
    assert r["evidence"][-1]["status"] == "unmatched"
    assert r["ranking"][0]["paper_id"] == "P007"
