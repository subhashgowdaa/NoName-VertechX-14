"""Run: py demo.py   (press Enter to move between cases)"""
import random
from investigation.mockdata import build
from investigation.service import Investigator
from investigation.simulator import make_leak

print("Loading 3,000 mock questions and 500 papers...")
questions, papers, words = build()
inv = Investigator(questions, papers)
rng = random.Random(7)

cases = [("single", "One paper leaked, with edits and decoys"),
         ("mixed", "Leak mixed from several papers"),
         ("setter", "A question setter leaked from memory"),
         ("fabricated", "Completely fake leak")]

for number, (kind, title) in enumerate(cases, 1):
    input(f"\nPress Enter for case {number}...")
    leak, truth = make_leak(rng, kind, questions, papers, words)
    r = inv.investigate(leak)
    print(f"\n=== Case {number}: {title} ===")
    print("Sample leaked line:", leak.splitlines()[0][:90])
    print(f"Questions: {r['total']}   Modified: {r['modified']}   Unmatched (possible fakes): {r['unmatched']}")
    print("Result:    ", r["result"])
    print("Confidence:", r["confidence"])
    print("Why:       ", r["reason"])
    for s in r["suspects"]:
        print(f"  Suspect {s['paper_id']}: {s['matched']} matched, {len(s['only_this_paper'])} only in this paper")
    if r["setter"]:
        print("  Suspect setter:", r["setter"])
    print("Top candidates:", ", ".join(f"{c['paper_id']} ({c['matched']})" for c in r["ranking"][:3]) or "none")
    print("Actual source:", ", ".join(sorted(truth)) or "none (fake)")
