from collections import Counter
from itertools import combinations
import numpy as np

class Analyser:
    def __init__(self, questions, assignments):
        self.setter = {q["id"]: q["setter"] for q in questions}
        self.col = {q["id"]: n for n, q in enumerate(questions)}
        self.papers = list(assignments)
        self.M = np.zeros((len(self.papers), len(questions)), dtype=bool)
        for p, pid in enumerate(self.papers):
            self.M[p, [self.col[q] for q in assignments[pid]]] = True

    def analyse(self, matched_ids, total):
        ids = sorted(set(i for i in matched_ids if i is not None))
        found = sum(i is not None for i in matched_ids)
        # always rank candidates, even when no source can be named
        hits = self.M[:, [self.col[i] for i in ids]].sum(1)
        ranking = [{"paper_id": self.papers[p], "matched": int(hits[p]), "share": round(int(hits[p]) / len(ids), 2)}
                   for p in np.argsort(hits)[::-1][:5] if hits[p]]
        res = {"ranking": ranking, "result": "inconclusive", "suspects": [], "setter": None, "confidence": "low", "reason": ""}
        if total == 0 or found / total < 0.4:
            res.update(result="likely_fabricated", reason="Few questions match the bank")
            return res
        if len(ids) < 12:
            res["reason"] = "Too few matched questions"
            return res

        setter, n = Counter(self.setter[i] for i in ids).most_common(1)[0]
        if n / len(ids) >= 0.8:
            res.update(result="setter_memory", setter=setter, confidence="medium",
                       reason=f"{n} of {len(ids)} matched questions come from one setter")
            return res

        H = self.M[:, [self.col[i] for i in ids]]          # papers x matched questions
        top = np.argsort(H.sum(1))[::-1][:30]
        min_gain = max(4, round(0.08 * len(ids)))
        best, covered = None, 0
        for k in (1, 2, 3):
            combo = max(combinations(top, k), key=lambda c: H[list(c)].any(0).sum())
            c = int(H[list(combo)].any(0).sum())
            if best is None or c - covered >= min_gain:
                best, covered = list(combo), c

        coverage = covered / len(ids)
        margin = len(ids)
        for p in best:                                      # could another paper replace this one?
            rest = [x for x in best if x != p]
            base = H[rest].any(0) if rest else np.zeros(len(ids), bool)
            gains = (H & ~base).sum(1)
            own = gains[p]
            gains[best] = -1
            margin = min(margin, int(own - gains.max()))

        if coverage < 0.85 or margin < 3:
            res["reason"] = "No clear set of up to 3 papers explains the leak"
            return res
        for p in best:
            others = [x for x in best if x != p]
            mine = [q for q, hit in zip(ids, H[p]) if hit]
            unique = [q for q, hit, o in zip(ids, H[p], H[others].any(0)) if hit and not o]
            res["suspects"].append({"paper_id": self.papers[p], "matched": len(mine), "only_this_paper": unique})
        res["suspects"].sort(key=lambda s: -s["matched"])
        res.update(result="single_paper" if len(best) == 1 else "mixed_source",
                   confidence="high" if coverage >= 0.95 and margin >= 6 else "medium",
                   reason=f"{covered} of {len(ids)} matched questions explained; lead of {margin} over next paper")
        return res
