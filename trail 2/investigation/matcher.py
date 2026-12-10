import numpy as np
from rapidfuzz import fuzz
from sklearn.feature_extraction.text import TfidfVectorizer
from .preprocess import clean

class Matcher:
    def __init__(self, questions, threshold=0.65):
        self.ids = [q["id"] for q in questions]
        self.texts = [clean(q["text"]) for q in questions]
        self.by_id = dict(zip(self.ids, self.texts))
        self.vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5))
        self.index = self.vec.fit_transform(self.texts)
        self.threshold = threshold

    def match(self, leaked):
        """Return (bank_id or None, score 0..1) for each leaked question."""
        if not leaked:
            return []
        sims = (self.vec.transform(leaked) @ self.index.T).toarray()
        out = []
        for text, row in zip(leaked, sims):
            top = np.argsort(row)[-5:]
            score, i = max(((row[i] + fuzz.token_sort_ratio(text, self.texts[i]) / 100) / 2, i) for i in top)
            out.append((self.ids[i] if score >= self.threshold else None, round(float(score), 3)))
        return out
