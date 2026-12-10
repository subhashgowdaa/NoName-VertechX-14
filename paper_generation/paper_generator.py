# paper_generator.py
"""Builds 500 distinct papers with fixed topic/difficulty composition,
setter caps, least-used exposure balancing and bounded pairwise overlap."""
import hashlib
import json
import random
from collections import Counter, defaultdict

from config import *


class PaperGenerationError(RuntimeError):
    pass


def _index_pools(bank):
    pools = defaultdict(list)
    for q in bank:
        pools[(q.topic, q.difficulty)].append(q)
    return pools


def _try_build_paper(pools, usage, rng):
    """Greedily pick 3 least-used questions per (topic, difficulty) pool,
    respecting the per-setter cap. Returns None if a pool cannot be filled."""
    chosen = []
    setter_count = Counter()
    for topic in TOPICS:
        for level in DIFFICULTY_LEVELS:
            candidates = sorted(
                pools[(topic, level)],
                key=lambda q: (usage[q.qid], rng.random()),
            )
            picked = 0
            for q in candidates:
                if setter_count[q.setter_id] >= MAX_PER_SETTER_PER_PAPER:
                    continue
                chosen.append(q)
                setter_count[q.setter_id] += 1
                picked += 1
                if picked == PICKS_PER_DIFFICULTY_PER_TOPIC:
                    break
            if picked < PICKS_PER_DIFFICULTY_PER_TOPIC:
                return None
    return chosen


def paper_digest(paper_id, question_ids):
    """Canonical SHA-256 digest of a paper's ordered question list."""
    payload = json.dumps({"paper_id": paper_id, "question_ids": list(question_ids)},
                         separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _paper_record(paper_no, questions):
    paper_id = f"P{paper_no:03d}"
    qids = [q.qid for q in questions]
    return {
        "paper_id": paper_id,
        "question_ids": qids,
        "topic_counts": dict(Counter(q.topic for q in questions)),
        "difficulty_counts": dict(Counter(q.difficulty for q in questions)),
        "setter_counts": {str(k): v for k, v in Counter(q.setter_id for q in questions).items()},
        "total_marks": sum(q.marks for q in questions),
        "sha256": paper_digest(paper_id, qids),
    }


def generate_papers(bank, num_papers=NUM_PAPERS, seed=DEFAULT_SEED,
                    max_overlap=MAX_PAIRWISE_OVERLAP):
    rng = random.Random(seed)
    pools = _index_pools(bank)
    usage = {q.qid: 0 for q in bank}
    accepted = []          # frozensets of accepted papers
    seen = set()           # exact duplicates
    papers = []

    for paper_no in range(1, num_papers + 1):
        chosen = None
        for _ in range(MAX_ATTEMPTS_PER_PAPER):
            candidate = _try_build_paper(pools, usage, rng)
            if candidate is None:
                continue
            signature = frozenset(q.qid for q in candidate)
            if signature in seen:
                continue
            if any(len(signature & prev) > max_overlap for prev in accepted):
                continue
            chosen = candidate
            seen.add(signature)
            break
        if chosen is None:
            raise PaperGenerationError(
                f"Could not build a valid paper #{paper_no} after "
                f"{MAX_ATTEMPTS_PER_PAPER} attempts; relax constraints or add questions."
            )
        rng.shuffle(chosen)                       # randomise question order
        accepted.append(frozenset(q.qid for q in chosen))
        for q in chosen:
            usage[q.qid] += 1
        papers.append(_paper_record(paper_no, chosen))
    return papers


def save_papers(papers, path):
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"num_papers": len(papers), "papers": papers}, f, indent=2)
