# Question Bank & Exam Paper Generation Module

## Design Overview

The fixed conditions give 10 topics with 300 questions each, and 40 setters with 75 items each (40 × 75 = 3,000). Each topic’s 300 questions split into three difficulty pools of 100 (Easy, Medium, Hard). Every paper takes exactly 3 questions from each of the 30 topic-difficulty pools, which gives 90 questions and 9 per topic. Because every paper has the same composition, the difficulty score (Easy = 1, Medium = 2, Hard = 3) is identical across all papers, which is verified in code.

Selection favours the least-used questions, with random tie-breaking. Across 500 papers, each question should therefore appear about 45,000 ÷ 3,000 = 15 times, which keeps exposure even. A setter may contribute at most 6 questions to any one paper. A candidate paper is rejected if it is identical to an earlier paper or shares more than 20 questions with any accepted paper. Each paper also gets a SHA-256 digest so the manifest can be checked later.

## Project Structure

- `config.py`: Fixed conditions, tunable parameters, and sanity assertions.
- `question_bank.py`: Generates the 3,000 sample questions and handles JSON serialization.
- `paper_generator.py`: Builds 500 distinct papers under topic, difficulty, setter, and overlap constraints.
- `verify_fairness.py`: Independently validates the bank structure, paper constraints, digests, and exposure fairness.
- `main.py`: Entry point orchestrating generation, centre assignment, output saving, and reporting.

## How to Run

Place the five Python files in one folder and run:

```bash
python main.py
```

The script writes `question_bank.json` and `papers_manifest.json`, then prints a `PASS` or `FAIL` report covering the bank structure, per-paper composition, setter caps, identical and overlapping papers, the difficulty score, paper digests, and question and setter exposure.

## Notes for Integration

- **Real Question Content:** The question text is generated from templates, so it is only placeholder content. Setters should replace it with real questions in `question_bank.json` while keeping the same `qid`, `topic`, `difficulty`, and `setter_id` values. Re-running `verify_bank` afterwards confirms the structure is still valid.
- **Seed & Digest Security:** The seed `DEFAULT_SEED` should stay secret until release. Anyone who knows it can regenerate every paper. The `sha256` digests detect edits to a paper, but an attacker who can rewrite the manifest could recompute them, so the digests should be anchored elsewhere, for example by signing them with Member 1’s AES or trustee mechanism.
- **Offline Payload Budget:** For the offline payload limit of 200 bytes, a paper can be sent as 90 question indices. With 3,000 questions each index needs 12 bits, so the payload is 90 × 12 = 1,080 bits, or 135 bytes, before any header or signature. This fits within the limit, but the header and any authentication tag must still fit in the remaining 65 bytes.
