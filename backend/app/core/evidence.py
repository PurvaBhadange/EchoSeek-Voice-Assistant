"""Select short, attributable evidence for questions about work and projects."""

import re
from itertools import groupby

from app.core.hybrid import STOP, Hit, terms

PERSONAL = re.compile(
    r"\b(?:my|mine|our|i (?:have|used|worked|build|built|made|created|developed)|(?:do|did|have|am) i)\b"
    r"|(?:मेरी|मेरे|मेरा|मैंने|मुझे)\s",
    re.IGNORECASE,
)
PROJECT = {"project", "projects", "portfolio"}
STACK = {"technology", "technologies", "stack", "tools", "frameworks", "libraries"}
# Specific ML libraries are evidence of ML tooling. General-purpose tools
# such as Python and NumPy alone do not establish an ML project.
ML_TOOLS = {
    "xgboost",
    "lightgbm",
    "catboost",
    "scikit-learn",
    "sklearn",
    "tensorflow",
    "pytorch",
    "keras",
}
ROLES = re.compile(
    r"\b(?:intern(?:ship)?|engineer|developer|analyst|scientist|consultant|"
    r"worked|implemented|built|trained|deployed|developed|designed|managed)\b",
    re.IGNORECASE,
)
QUESTION_WORDS = (
    "i do did does have has had used use uses using work worked with on "
    "show list tell me about demonstrate demonstrates highlight skill skills experience "
    "relevant professional practical hands background can you please from resume cv "
    "tech were build built made making creating created developing developed building while include showcase describe explain summarize"
)
FILLER = STOP | PROJECT | STACK | set(QUESTION_WORDS.split())
HEADER = re.compile(
    r"^(?:skills?|languages?|education|projects|experience|"
    r"technical skills|databases|tools|backend|programming languages)\b",
    re.IGNORECASE,
)


def intent(query):
    # Normalize common dictation artifacts only in their local context.
    cleaned = re.sub(r"\b(?:take|tek|tech)\s+stack\b", "stack", query, flags=re.IGNORECASE)
    words = set(terms(re.sub(r"['’]s\b", "", cleaned, flags=re.IGNORECASE)))
    personal = bool(PERSONAL.search(query))
    if (
        words & PROJECT
        and not words & STACK
        and (personal or words & {"projects", "describe", "explain", "summarize", "about"})
    ):
        kind = "projects"
    elif words & STACK and words & {"used", "uses", "use", "using", "stack", "built", "in", "for"}:
        kind = "stack"
    elif personal and "experience" in words:
        kind = "experience"
    else:
        return None
    anchors = words - FILLER
    if kind == "projects":
        anchors -= {"entire", "whole", "all", "across", "any", "overall", "throughout", "various"}
    if "machine-learning" in anchors:
        anchors = (anchors - {"machine-learning"}) | {"machine", "learning"}
    if kind == "projects" and (
        not anchors or words & {"describe", "about", "explain", "summarize"}
    ):
        return "overview", anchors
    if kind == "stack" and not anchors:
        return None
    return kind, anchors


def concepts(text):
    words = set(terms(text))
    if words & (ML_TOOLS | {"ml", "machine-learning"}):
        words.update(("machine", "learning"))
    if {"machine", "learning"} <= words:
        words.add("ml")
    return words


def windows(text, kind, anchors):
    # Keep the heading attached to its evidence, but stop before the next bullet.
    for block in re.split(r"[•◦]|\n\s*[-*]\s+", text):
        lines = list(re.finditer(r"[^\n]+", block))
        for i, line in enumerate(lines):
            heading = line.group().strip()
            if not heading or len(heading) > 400 or HEADER.search(heading):
                continue
            if kind == "experience":
                if not ROLES.search(heading):
                    continue
                first = i
                if i and len(lines[i - 1].group()) < 80 and not HEADER.search(lines[i - 1].group()):
                    first -= 1
                    if (
                        first
                        and lines[first].group().strip().lower() in {"remote", "hybrid", "onsite"}
                        and not HEADER.search(lines[first - 1].group())
                    ):
                        first -= 1
                end = line.end()
                if i + 1 < len(lines) and re.search(r"\b(?:19|20)\d\d\b", lines[i + 1].group()):
                    end = lines[i + 1].end()
                quote = block[lines[first].start() : end].strip()
            else:
                # A project heading plus a nearby tool list, or a prose statement.
                named = re.search(r"\s[–—|-]\s|\bproject\b", heading, re.IGNORECASE)
                prose = re.search(
                    r"\b(?:uses?|used|built with|powered by|written in)\b", heading, re.IGNORECASE
                )
                if not (named or prose or (kind == "stack" and anchors <= concepts(heading))):
                    continue
                end = line.end()
                if i + 1 < len(lines) and not prose:
                    following = lines[i + 1].group().strip()
                    if not HEADER.search(following) and (
                        "," in following
                        or re.match(r"(?:tech|stack|tools|built with)", following, re.IGNORECASE)
                    ):
                        end = lines[i + 1].end()
                if kind == "overview" and not ((named and end > line.end()) or prose):
                    # A loose stack or a job bullet cannot identify a project.
                    continue
                quote = block[line.start() : end].strip()
                if (
                    not prose
                    and "," not in quote
                    and not re.search(r"stack:|built with", quote, re.IGNORECASE)
                ):
                    continue
                if kind == "stack" and not anchors <= concepts(heading):
                    continue
            if len(quote) <= 400 and anchors <= concepts(quote):
                yield quote


def documents(chunks):
    """Rejoin stored overlap for adjacent lines split across chunks of the same file."""
    for _, group in groupby(chunks, key=lambda chunk: chunk.passage_id):
        first, *remaining = group
        parts = [first.text]
        end = first.start + len(first.text)
        for chunk in remaining:
            if chunk.start > end:
                # Whitespace between chunks was stripped during ingestion. Never
                # fabricate that text or cite a quote spanning the missing gap.
                yield first, "".join(parts)
                first, parts = chunk, []
            parts.append(chunk.text[max(0, end - chunk.start) :])
            end = chunk.start + len(chunk.text)
        yield first, "".join(parts)


def focused_hits(index, request, engine, vector, k, threshold):
    """Rescore bounded source spans, including ones buried inside low-scoring chunks."""
    kind, anchors = request
    candidates = {}
    for chunk, text in documents(index.chunks):
        for quote in windows(text, kind, anchors):
            if engine.fits(quote):
                start = text.index(quote)
                # Keep purpose text adjacent to its own heading. Score the compact
                # heading + stack so lengthy descriptions do not dilute retrieval.
                end = start + len(quote)
                if kind in {"overview", "projects"}:
                    goal = re.match(
                        r"\s*◦?\s*(?:goal|purpose|objective):\s*[^◦•]{1,320}?[.!?](?=\s|$)",
                        text[end : end + 360],
                        re.IGNORECASE,
                    )
                    if goal:
                        end += goal.end()
                if kind == "projects" and "ml" in concepts(" ".join(anchors)):
                    engine_detail = re.match(
                        r"\s*◦?\s*(?:ML|machine learning)(?: engine| model)?\s*:\s*[^◦•\n]{1,250}(?=\n|[◦•]|$)",
                        text[end : end + 300],
                        re.IGNORECASE,
                    )
                    if engine_detail:
                        end += engine_detail.end()
                candidates.setdefault(quote, (chunk, chunk.start + start, text[start:end]))
            if len(candidates) >= 16:
                break
        if len(candidates) >= 16:
            break
    if not candidates:
        return []
    if kind == "stack":
        # Prefer a full project name over a longer name containing it.
        exact = {
            q: value
            for q, value in candidates.items()
            if set(terms(re.split(r"\s+[–—|-]\s+|\n", q, maxsplit=1)[0])) == anchors
        }
        if exact:
            candidates = exact
    scores = engine.embed_passages(list(candidates)) @ vector
    hits = []
    for (chunk, start, quote), score in zip(candidates.values(), scores, strict=True):
        if score >= threshold:
            span = chunk.model_copy(
                update={"text": quote, "start": start, "chunk_id": f"{chunk.passage_id}:{start}"}
            )
            hits.append(Hit(chunk=span, score=float(score)))
    return sorted(hits, key=lambda hit: hit.score, reverse=True)[:k]


def complete_sentences(hits, chunks):
    """Extend cut sentences within one upload. Never bridge missing offsets or files."""
    for first, text in documents(chunks):
        for hit in hits:
            chunk = hit.chunk
            if chunk.passage_id != first.passage_id:
                continue
            start = chunk.start - first.start
            end = start + len(chunk.text)
            if start < 0 or end > len(text):
                continue
            before = text[max(0, start - 400) : start]
            after = text[end : end + 400]
            if start and not re.search(r"[.!?।。]\s*$|\n\s*$", before):
                boundaries = list(re.finditer(r"[.!?।。]\s+|\n+", before))
                if boundaries:
                    start -= len(before) - boundaries[-1].end()
                elif len(before) < 400:
                    start = 0
            if after and not re.search(r"[.!?।。]$", chunk.text) and not after.startswith("\n"):
                stop = re.search(r"[.!?।。](?=\s|$)|\n", after)
                if stop:
                    end += stop.end()
                elif len(after) < 400:
                    end += len(after)
            if len(text[start:end]) <= 1200 and text[start:end] != chunk.text:
                hit.chunk = chunk.model_copy(
                    update={"text": text[start:end].strip(), "start": first.start + start}
                )
    return hits
