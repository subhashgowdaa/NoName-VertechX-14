import random, sys
from .mockdata import build
from .service import Investigator
from .simulator import make_leak

EXPECTED = {"single": "single_paper", "mixed": "mixed_source", "setter": "setter_memory", "fabricated": "likely_fabricated"}

def run(trials=100, seed=100):
    qs, papers, words = build()
    inv, rng = Investigator(qs, papers), random.Random(seed)
    for kind, label in EXPECTED.items():
        right = unsure = wrong_name = 0
        for _ in range(trials):
            leak, truth = make_leak(rng, kind, qs, papers, words)
            r = inv.investigate(leak)
            named = {s["paper_id"] for s in r["suspects"]} | ({r["setter"]} if r["setter"] else set())
            right += r["result"] == label and named == truth
            unsure += r["result"] == "inconclusive"
            wrong_name += bool(named - truth)
        print(f"{kind:11} correct {right/trials:6.1%}  inconclusive {unsure/trials:6.1%}  wrongly named {wrong_name/trials:6.1%}")

if __name__ == "__main__":
    run(int(sys.argv[1]) if len(sys.argv) > 1 else 100)
