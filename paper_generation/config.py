# config.py
"""Fixed conditions and tunable parameters for the paper generation module."""

TOPICS = [
    "Mathematics", "Physics", "Chemistry", "Biology", "Computer Science",
    "English", "History", "Geography", "Economics", "General Reasoning",
]
NUM_TOPICS = len(TOPICS)                                   # 10
NUM_SETTERS = 40
ITEMS_PER_SETTER = 75
TOTAL_QUESTIONS = 3000                                     # 40 * 75 = 3000
QUESTIONS_PER_TOPIC = TOTAL_QUESTIONS // NUM_TOPICS        # 300

DIFFICULTY_LEVELS = ("Easy", "Medium", "Hard")
DIFFICULTY_SCORE = {"Easy": 1, "Medium": 2, "Hard": 3}

NUM_PAPERS = 500                                           # one paper per centre
QUESTIONS_PER_PAPER = 90
QUESTIONS_PER_TOPIC_PER_PAPER = 9
PICKS_PER_DIFFICULTY_PER_TOPIC = 3                         # 3 Easy + 3 Medium + 3 Hard = 9
MAX_PER_SETTER_PER_PAPER = 6
MARKS_PER_QUESTION = 1
MAX_PAIRWISE_OVERLAP = 20                                  # max shared questions between two papers
MAX_ATTEMPTS_PER_PAPER = 500
DEFAULT_SEED = 2026                                        # keep secret until release

# Sanity checks on the fixed conditions
assert NUM_SETTERS * ITEMS_PER_SETTER == TOTAL_QUESTIONS
assert NUM_TOPICS * QUESTIONS_PER_TOPIC_PER_PAPER == QUESTIONS_PER_PAPER
assert len(DIFFICULTY_LEVELS) * PICKS_PER_DIFFICULTY_PER_TOPIC == QUESTIONS_PER_TOPIC_PER_PAPER
assert QUESTIONS_PER_TOPIC % len(DIFFICULTY_LEVELS) == 0
