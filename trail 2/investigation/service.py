import json
from pathlib import Path
from .analyser import Analyser
from .matcher import Matcher
from .preprocess import split_questions

class Investigator:
    """Build once at startup, then call investigate() for each leak."""
    def __init__(self, questions, assignments):
        self.matcher = Matcher(questions)
        self.analyser = Analyser(questions, assignments)

    @classmethod
    def from_folder(cls, folder="data"):
        load = lambda name: json.loads((Path(folder) / name).read_text(encoding="utf-8"))
        return cls(load("questions.json"), load("assignments.json"))

    def investigate(self, leaked_text):
        leaked = split_questions(leaked_text)
        matches = self.matcher.match(leaked)
        report = self.analyser.analyse([m[0] for m in matches], len(leaked))
        evidence = []
        for text, (qid, score) in zip(leaked, matches):
            status = "unmatched" if qid is None else "exact" if text == self.matcher.by_id[qid] else "modified"
            evidence.append({"leaked": text, "bank_id": qid, "score": score, "status": status})
        report.update(modified=sum(e["status"] == "modified" for e in evidence), total=len(leaked), unmatched=sum(m[0] is None for m in matches),
                      evidence=evidence)
        return report
