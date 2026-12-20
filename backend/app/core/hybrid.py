"""Keyword retrieval and rank fusion over only the caller's authorized indexes."""

import re
from collections import Counter, defaultdict
from math import log1p
from unicodedata import normalize

from app.core.chunker import Chunk
from pydantic import BaseModel


class Hit(BaseModel):
    chunk: Chunk
    score: float
    keyword_rank: int | None = None
    fusion: float = 0


# Preserve combining marks in Indic text and punctuation in terms like C++ and C#.
WORD = re.compile(r"[\w\u0900-\u0dff]+(?:[-.][\w\u0900-\u0dff]+)*(?:\+\+|#)?")
STOP = {
    "is",
    "a",
    "an",
    "the",
    "what",
    "which",
    "of",
    "to",
    "at",
    "was",
    "how",
    "who",
    "where",
    "in",
    "for",
    "my",
    "and",
    "are",
    "है",
    "में",
    "का",
    "की",
    "के",
    "क्या",
}


def terms(text):
    return WORD.findall(normalize("NFKC", text).casefold())


class Keywords:
    def __init__(self, chunks):
        self.postings = defaultdict(list)
        self.lengths = []
        for i, chunk in enumerate(chunks):
            words = terms(chunk.text)
            self.lengths.append(len(words))
            for word, count in Counter(words).items():
                self.postings[word].append((i, count))
        self.total = sum(self.lengths)


def lexical(indexes, query, limit):
    """BM25 with k1=1.2 and b=0.75. Use common statistics across visible collections."""
    n = sum(len(index.chunks) for index in indexes)
    total = sum(index.keywords.total for index in indexes)
    if not total:
        return []
    avg = total / n
    scores = Counter()
    for word in sorted(set(terms(query)) - STOP):
        lists = [index.keywords.postings.get(word, ()) for index in indexes]
        df = sum(map(len, lists))
        idf = log1p((n - df + 0.5) / (df + 0.5))
        for index, postings in zip(indexes, lists, strict=True):
            for i, count in postings:
                norm = 0.25 + 0.75 * index.keywords.lengths[i] / avg
                scores[index, i] += idf * count * 2.2 / (count + 1.2 * norm)
    return [key for key, _ in scores.most_common(limit)]


def hybrid_search(indexes, query, vector, k, threshold):

    # The vector score stays a cosine, even when a lexical result joins the pool.
    limit = max(32, k * 4)
    candidates = {}
    for index in indexes:
        for hit in index.search(vector, limit, threshold):
            candidates[hit.chunk.chunk_id] = hit
    ranks = {}
    for rank, (index, i) in enumerate(lexical(indexes, query, limit), 1):
        chunk = index.chunks[i]
        key = chunk.chunk_id
        ranks[key] = rank
        if key not in candidates:
            score = float(index.index.reconstruct(i) @ vector)
            if score >= threshold:
                candidates[key] = Hit(chunk=chunk, score=score)
    ordered = sorted(candidates.values(), key=lambda h: h.score, reverse=True)
    boost = 1.2 if len(terms(query)) <= 2 else 0.25
    for rank, hit in enumerate(ordered, 1):
        hit.keyword_rank = ranks.get(hit.chunk.chunk_id)
        # Weighted reciprocal rank fusion. Prefer multilingual semantics for questions.
        hit.fusion = 1 / (3 + rank)
        if hit.keyword_rank:
            hit.fusion += boost / (3 + hit.keyword_rank)
    return sorted(ordered, key=lambda h: h.fusion, reverse=True)[:k]


def excerpt(chunk, query):
    """Keep a verbatim, bounded window around a short lookup in a long upload."""
    text = chunk.text
    if chunk.source != "Upload" or len(text) <= 240 or len(terms(query)) > 3:
        return text
    needle = re.search(r"(?<!\w)" + re.escape(query.strip()) + r"(?!\w)", text, re.IGNORECASE)
    if not needle:
        return text
    start = max(0, needle.start() - 75)
    end = min(len(text), needle.end() + 140)
    before = text[start : needle.start()]
    boundary = max(before.rfind(mark) for mark in ("\n", "•", ". ", "। "))
    if boundary >= 0:
        start += boundary + 1
    elif start:
        start += max(0, before.find(" ") + 1)
    after = text[needle.end() : end]
    stop = re.search(r"\n|•|[.!?।](?=\s)", after)
    if stop:
        end = needle.end() + stop.start() + 1
    elif end < len(text) and " " in after:
        end = needle.end() + after.rfind(" ")
    return text[start:end].strip(" \n•")
