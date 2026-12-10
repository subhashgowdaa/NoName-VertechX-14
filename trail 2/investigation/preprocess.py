import re

NUMBERING = re.compile(r"^\s*(?:(?:q|question)\s*\.?\s*\d+\s*[.):\-]?|\d+\s*[.)](?!\d)|\(\d+\))\s*", re.I)

def clean(text):
    """Lowercase and tidy one question; numbers and maths symbols are kept."""
    text = NUMBERING.sub("", text)
    return re.sub(r"\s+", " ", text).strip().lower()

def split_questions(leak):
    """One question per line."""
    return [q for q in (clean(line) for line in leak.splitlines()) if q]
