# question_bank.py
"""Generates the 3,000 sample questions. Replace the generated text with
real setter-authored content by editing the JSON file or calling save/load."""
import json
import random
from dataclasses import dataclass, asdict

from config import (TOPICS, NUM_SETTERS, QUESTIONS_PER_TOPIC, DIFFICULTY_LEVELS,
                    MARKS_PER_QUESTION, DEFAULT_SEED)


@dataclass(frozen=True)
class Question:
    qid: str
    topic: str
    difficulty: str
    setter_id: int
    text: str
    marks: int = MARKS_PER_QUESTION


TEMPLATES = [
    "[{level}] {topic} item {n}: Explain the core principle behind concept {a} "
    "and apply it to a case with parameter {b}.",
    "[{level}] {topic} item {n}: Given quantity {a} and constraint {b}, derive "
    "the result and justify each step.",
    "[{level}] {topic} item {n}: Identify the error in a worked solution that "
    "uses value {a} with factor {b}.",
]


def _make_text(topic, difficulty, n, rng):
    template = TEMPLATES[n % len(TEMPLATES)]
    return template.format(level=difficulty, topic=topic, n=n,
                           a=rng.randint(2, 99), b=rng.randint(2, 99))


def generate_question_bank(seed=DEFAULT_SEED):
    """Create 300 questions per topic, 100 per difficulty, round-robin setters."""
    rng = random.Random(seed)
    per_pool = QUESTIONS_PER_TOPIC // len(DIFFICULTY_LEVELS)
    bank = []
    for t_idx, topic in enumerate(TOPICS):
        for j in range(QUESTIONS_PER_TOPIC):
            global_idx = t_idx * QUESTIONS_PER_TOPIC + j
            difficulty = DIFFICULTY_LEVELS[j // per_pool]
            setter_id = global_idx % NUM_SETTERS + 1          # 1..40, 75 each
            bank.append(Question(
                qid=f"Q{global_idx + 1:04d}",
                topic=topic,
                difficulty=difficulty,
                setter_id=setter_id,
                text=_make_text(topic, difficulty, j + 1, rng),
            ))
    return bank


def save_bank(bank, path):
    with open(path, "w", encoding="utf-8") as f:
        json.dump([asdict(q) for q in bank], f, indent=2, ensure_ascii=False)


def load_bank(path):
    with open(path, encoding="utf-8") as f:
        return [Question(**row) for row in json.load(f)]
