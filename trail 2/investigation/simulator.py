import random
from .mockdata import question

def edit(rng, text, words, rate=0.10):
    toks = text.split()
    for i in rng.sample(range(len(toks)), int(len(toks) * rate)):
        toks[i] = rng.choice(words)
    return " ".join(toks)

def make_leak(rng, kind, questions, papers, words):
    """Return (leaked_text, truth). kind: single, mixed, setter, fabricated."""
    text = {q["id"]: q["text"] for q in questions}
    size = rng.randint(20, 90)
    truth, ids = set(), []
    if kind in ("single", "mixed"):
        truth = set(rng.sample(list(papers), 1 if kind == "single" else rng.randint(2, 3)))
    decoys = size if kind == "fabricated" else int(size * rng.uniform(0, 0.2))
    real = size - decoys
    if kind == "setter":
        s = rng.choice(sorted({q["setter"] for q in questions}))
        truth = {s}
        own = [q["id"] for q in questions if q["setter"] == s]
        ids = rng.sample(own, min(real, len(own)))
    elif truth:
        pools = [rng.sample(papers[p], 90) for p in truth]
        i = 0
        while len(ids) < real:
            q = pools[i % len(pools)].pop()
            i += 1
            if q not in ids:
                ids.append(q)
    lines = [edit(rng, text[i], words) for i in ids] + [question(rng, words) for _ in range(decoys)]
    rng.shuffle(lines)
    return "\n".join(f"{n}. {l}" for n, l in enumerate(lines, 1)), truth
