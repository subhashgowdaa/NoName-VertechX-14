# verify_fairness.py
"""Independent checks on the question bank and generated papers."""
from collections import Counter
from itertools import combinations

from config import *
from paper_generator import paper_digest

POOL_SIZE = QUESTIONS_PER_TOPIC // len(DIFFICULTY_LEVELS)


def verify_bank(bank):
    fails = []
    if len(bank) != TOTAL_QUESTIONS:
        fails.append(f"Bank has {len(bank)} questions, expected {TOTAL_QUESTIONS}")
    if len({q.qid for q in bank}) != len(bank):
        fails.append("Duplicate question IDs")
    if len({q.text for q in bank}) != len(bank):
        fails.append("Duplicate question texts")

    topic_counts = Counter(q.topic for q in bank)
    for t in TOPICS:
        if topic_counts[t] != QUESTIONS_PER_TOPIC:
            fails.append(f"Topic {t}: {topic_counts[t]} questions, expected {QUESTIONS_PER_TOPIC}")

    pool_counts = Counter((q.topic, q.difficulty) for q in bank)
    for t in TOPICS:
        for d in DIFFICULTY_LEVELS:
            if pool_counts[(t, d)] != POOL_SIZE:
                fails.append(f"Pool ({t}, {d}): {pool_counts[(t, d)]}, expected {POOL_SIZE}")

    setter_counts = Counter(q.setter_id for q in bank)
    if set(setter_counts) - set(range(1, NUM_SETTERS + 1)):
        fails.append("Unknown setter IDs present")
    for s in range(1, NUM_SETTERS + 1):
        if setter_counts[s] != ITEMS_PER_SETTER:
            fails.append(f"Setter {s}: {setter_counts[s]} items, expected {ITEMS_PER_SETTER}")

    if any(q.marks != MARKS_PER_QUESTION for q in bank):
        fails.append("Marks value mismatch")
    return fails


def verify_papers(bank, papers, max_overlap=MAX_PAIRWISE_OVERLAP):
    fails = []
    by_id = {q.qid: q for q in bank}
    if len(papers) != NUM_PAPERS:
        fails.append(f"{len(papers)} papers generated, expected {NUM_PAPERS}")

    exposure = Counter()
    score_totals = set()
    sets = []

    for paper in papers:
        pid = paper["paper_id"]
        qids = paper["question_ids"]

        if len(qids) != QUESTIONS_PER_PAPER:
            fails.append(f"{pid}: {len(qids)} questions, expected {QUESTIONS_PER_PAPER}")
        if len(set(qids)) != len(qids):
            fails.append(f"{pid}: duplicate questions inside paper")
        unknown = [q for q in qids if q not in by_id]
        if unknown:
            fails.append(f"{pid}: unknown question IDs {unknown[:5]}")
            continue

        qs = [by_id[q] for q in qids]
        topic_counts = Counter(q.topic for q in qs)
        for t in TOPICS:
            if topic_counts[t] != QUESTIONS_PER_TOPIC_PER_PAPER:
                fails.append(f"{pid}: topic {t} has {topic_counts[t]}")

        pool_counts = Counter((q.topic, q.difficulty) for q in qs)
        for t in TOPICS:
            for d in DIFFICULTY_LEVELS:
                if pool_counts[(t, d)] != PICKS_PER_DIFFICULTY_PER_TOPIC:
                    fails.append(f"{pid}: ({t}, {d}) has {pool_counts[(t, d)]}")

        if max(Counter(q.setter_id for q in qs).values()) > MAX_PER_SETTER_PER_PAPER:
            fails.append(f"{pid}: a setter exceeds {MAX_PER_SETTER_PER_PAPER} questions")
        if sum(q.marks for q in qs) != QUESTIONS_PER_PAPER * MARKS_PER_QUESTION:
            fails.append(f"{pid}: total marks mismatch")
        if paper["sha256"] != paper_digest(pid, qids):
            fails.append(f"{pid}: digest mismatch (manifest altered?)")

        score_totals.add(sum(DIFFICULTY_SCORE[q.difficulty] for q in qs))
        exposure.update(qids)
        sets.append((pid, frozenset(qids)))

    if len(score_totals) > 1:
        fails.append(f"Difficulty score differs across papers: {sorted(score_totals)}")

    max_seen = 0
    for (p1, s1), (p2, s2) in combinations(sets, 2):
        overlap = len(s1 & s2)
        max_seen = max(max_seen, overlap)
        if overlap == QUESTIONS_PER_PAPER:
            fails.append(f"{p1} and {p2} are identical")
        elif overlap > max_overlap:
            fails.append(f"{p1} and {p2} share {overlap} questions (limit {max_overlap})")

    exposure_counts = [exposure.get(q.qid, 0) for q in bank]
    setter_uses = Counter()
    for q in bank:
        setter_uses[q.setter_id] += exposure.get(q.qid, 0)

    stats = {
        "papers_checked": len(sets),
        "max_pairwise_overlap": max_seen,
        "difficulty_scores_seen": sorted(score_totals),
        "question_exposure_min": min(exposure_counts),
        "question_exposure_max": max(exposure_counts),
        "question_exposure_mean": round(sum(exposure_counts) / len(exposure_counts), 2),
        "setter_uses_min": min(setter_uses.values()),
        "setter_uses_max": max(setter_uses.values()),
    }
    return fails, stats


def print_report(title, fails, stats=None):
    print(f"\n=== {title} ===")
    print("PASS" if not fails else f"FAIL ({len(fails)} issue(s))")
    for f in fails[:20]:
        print("  -", f)
    if len(fails) > 20:
        print(f"  ... {len(fails) - 20} more")
    if stats:
        for k, v in stats.items():
            print(f"  {k}: {v}")
