"""Resolve a named résumé from the caller's uploads without exposing contact lines."""

import re

from app.core.evidence import documents
from app.core.guardrails import source
from app.core.hybrid import Hit, terms

PROFILE = re.compile(
    r"(?:tell me about|who is|describe|introduce)\s+([\w.'’ -]{2,80})[?!.]*", re.IGNORECASE
)
SECTION = re.compile(
    r"^(?:work |professional )?(experience|education|projects|skills)\s*:?$", re.IGNORECASE
)
ROLE = re.compile(
    r"\b(?:intern(?:ship)?|engineer|developer|analyst|scientist|consultant|manager|designer|researcher|teacher|assistant)\b",
    re.IGNORECASE,
)
DEGREE = re.compile(r"\b(?:bachelor|master|ph\.?d|[bm]\.?(?:tech|sc|eng|ba|s|e)\b)", re.IGNORECASE)


def matches_name(header, requested):
    # PDF glyph spacing can turn a single name into several tokens. Only
    # accept complete token groups, never an arbitrary substring of a name.
    if not re.fullmatch(r"[^\W\d_][^\d@|,:;()]{1,95}", header):
        return False
    words = terms(header)
    for name in requested:
        joined = ""
        while words and len(joined) < len(name):
            if not joined and not name.startswith(words[0]):
                words.pop(0)
                continue
            joined += words.pop(0)
        if joined != name:
            return False
    return True


def profile_hits(chunks, query, engine, vector, threshold, limit):
    match = PROFILE.fullmatch(query.strip())
    if not match:
        return None
    requested = terms(match[1])
    if not requested or len(requested) > 5:
        return None
    profiles = []
    for chunk, text in documents(chunks):
        if chunk.start:
            continue
        title = text.splitlines()[0].strip()
        if not matches_name(title, requested):
            continue
        section = None
        facts = {}
        for line in text.splitlines()[1:]:
            line = line.strip(" •◦-\t")
            heading = SECTION.fullmatch(line)
            if heading:
                section = heading[1].lower()
                continue
            if not line or len(line) > 180 or re.search(r"@|https?://|\d{7}", line):
                continue
            if section == "experience" and ROLE.search(line):
                facts.setdefault(section, line)
            if section == "education" and DEGREE.search(line):
                facts.setdefault(section, line)
        if facts:
            profiles.append((chunk, text, title, list(facts.values())))
    if not profiles:
        return None
    if len(profiles) > 1:
        return []  # Do not combine different people with the same first name.
    chunk, text, title, facts = profiles[0]
    score = float(engine.embed_passages([title])[0] @ vector)
    if score < threshold:
        return []
    hits = []
    for quote in [title, *facts][:limit]:
        start = text.index(quote)
        span = chunk.model_copy(
            update={"text": quote, "start": start, "chunk_id": f"{chunk.passage_id}:{start}"}
        )
        hits.append(Hit(chunk=span, score=score, profile=True))
    return hits


def profile_answer(query, hits):
    header = hits[0].chunk.text
    # Preserve the exact original heading in Sources.
    name = PROFILE.fullmatch(query.strip())[1].strip(" .").title()
    facts = []
    for hit in hits[1:]:
        fact = re.split(
            r"\s+(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+)?(?:19|20)\d{2}\b",
            hit.chunk.text,
        )[0].rstrip(" .")
        facts.append(fact)
    if not facts:
        return f"The matching résumé is headed “{header}”.", [source(hits[0], header)]
    return f"{name}’s résumé lists " + " and ".join(facts) + ".", [
        source(h, h.chunk.text) for h in hits
    ]
