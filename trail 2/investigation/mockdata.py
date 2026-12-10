"""Artificial questions and papers, only until Member 2's real data is ready."""
import json, random
from pathlib import Path

def vocabulary(rng, n=1500):
    c, v = "bcdfglmnprstv", "aeiou"
    return ["".join(rng.choice(c) + rng.choice(v) for _ in range(rng.randint(2, 4))) for _ in range(n)]

def question(rng, words):
    return (f"{rng.choice(['Find', 'Calculate', 'Explain', 'Which', 'State', 'Determine'])} the "
            + " ".join(rng.sample(words, rng.randint(7, 13))) + f" when x = {rng.randint(2, 99)}?")

def build(seed=1):
    rng = random.Random(seed)
    words = vocabulary(rng)
    qs = [{"id": f"Q{i:04}", "text": question(rng, words), "topic": i % 10, "setter": f"S{i // 75:02}"} for i in range(3000)]
    papers = {}
    for p in range(500):
        chosen, per_setter = [], {}
        for t in range(10):
            pool, k = rng.sample(qs[t::10], 300), 0
            for q in pool:
                if per_setter.get(q["setter"], 0) < 6:
                    chosen.append(q["id"]); per_setter[q["setter"]] = per_setter.get(q["setter"], 0) + 1; k += 1
                if k == 9:
                    break
        papers[f"P{p:03}"] = chosen
    return qs, papers, words

if __name__ == "__main__":
    qs, papers, _ = build()
    Path("data").mkdir(exist_ok=True)
    Path("data/questions.json").write_text(json.dumps(qs))
    Path("data/assignments.json").write_text(json.dumps(papers))
