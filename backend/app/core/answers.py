"""Build concise answers locally and keep the original evidence separate."""

import re

from app.core.evidence import FILLER, ML_TOOLS, intent
from app.core.guardrails import source
from app.core.hybrid import terms


def sentence(text):
    text = " ".join(text.split())
    return text if text.endswith((".", "!", "?", "।", "。")) else text + "."


def project_answer(quote, kind, anchors):
    heading, _, tools = quote.partition("\n")
    if not tools:
        return sentence(heading)
    title = re.split(r"\s+[–—|-]\s+", heading, maxsplit=1)
    name = title[0]
    description = title[1] if len(title) == 2 else ""
    sections = re.split(
        r"\s*◦?\s*(?:ML|machine learning)(?: engine| model)?\s*:\s*",
        tools,
        maxsplit=1,
        flags=re.IGNORECASE,
    )
    tools = sections[0]
    parts = re.split(
        r"\s*◦?\s*(?:goal|purpose|objective):\s*", tools, maxsplit=1, flags=re.IGNORECASE
    )
    tools = parts[0].strip()
    if kind == "projects" and ({"machine", "learning"} <= anchors or "ml" in anchors):
        libraries = [t.strip() for t in tools.split(",") if set(terms(t)) & ML_TOOLS]
        if libraries:
            context = f" ({description})" if description else ""
            if len(sections) == 2:
                return sentence(
                    f"{name}{context} uses a machine learning model described as “{sections[1].strip().rstrip('.')}”"
                )
            return sentence(
                f"The document lists {' and '.join(libraries)} in the technology stack for {name}{context}"
            )
    if len(parts) == 2 and kind == "overview":
        goal = " ".join(parts[1].split())
        if re.match(r"^(?:Turned|Built|Implemented|Created|Developed) ", goal):
            return sentence(f"{name} {goal[0].lower()}{goal[1:]}")
        if re.search(
            r"\b(?:tool|assistant|system|app|platform|service|application|model|dashboard) (?:that|for|designed to)\b",
            goal,
            re.IGNORECASE,
        ) and not re.match(r"^(?:An?|The|To) ", goal):
            article = "an" if goal[0].lower() in "aeiou" else "a"
            return sentence(f"{name} is {article} {goal[0].lower()}{goal[1:]}")
        return sentence(f"The stated goal for {name} is “{goal.rstrip('.')}”")
    description = re.sub(r"Live Demo$", "", description).strip()
    tools = re.sub(
        r"^(?:tech(?: stack)?|stack|tools|built with)\b\s*:?\s*", "", tools, flags=re.IGNORECASE
    )
    items = [item.strip() for item in tools.rstrip(".").split(",") if item.strip()]
    if len(items) > 1 and not items[-1].lower().startswith("and "):
        tools = ", ".join(items[:-1]) + (", " if len(items) > 2 else " ") + "and " + items[-1]
    if description and kind != "stack":
        name += f" ({description})"
    return sentence(f"{name} uses {tools}")


def focused_answer(query, hits, kind, anchors):
    if kind == "experience":
        lines = [
            sentence("The document lists " + ", ".join(h.chunk.text.splitlines())) for h in hits
        ]
    else:
        lines = [project_answer(h.chunk.text, kind, anchors) for h in hits]
    if kind == "overview" and len(lines) > 1 and "project" in terms(query):
        lines.append("Which project would you like to explore?")
    return "\n\n".join(lines), [source(h, h.chunk.text) for h in hits]


def prose_answer(query, hits, limit):
    """Cover distinct parts of a question without repeating overlapping sentences."""
    top = hits[0]
    wanted = set(terms(query)) - FILLER - {"when", "why"}
    candidates = []
    for hit in hits:
        if hit.chunk.passage_id != top.chunk.passage_id:
            continue
        for part in re.split(r"(?<=[.!?।。])\s+|[•◦]|\n\s*\n", hit.chunk.text):
            quote = part.strip()
            if not quote or len(quote) > 600:
                continue
            # Chunks can start in the middle of a sentence in the overlap.
            if hit.chunk.start and hit.chunk.text.startswith(quote) and quote[0].islower():
                continue
            matched = wanted.intersection(terms(quote))
            if matched or not wanted:
                candidates.append((matched, hit, quote))
    if not candidates:
        # Do not use keyword absence to reject translations.
        if (
            len(top.chunk.text) <= 240
            and not re.search(r"[•◦]", top.chunk.text)
            and (
                bool(re.search(r"[a-z]", query, re.IGNORECASE))
                != bool(re.search(r"[a-z]", top.chunk.text, re.IGNORECASE))
            )
        ):
            return top.chunk.text, [source(top, top.chunk.text)]
        return "", []
    selected = []
    remaining = wanted.copy()
    while candidates and len(selected) < min(3, limit):
        best = max(candidates, key=lambda c: len(c[0] & remaining))
        matched, hit, quote = best
        if selected and not matched & remaining:
            break
        selected.append((hit, quote))
        remaining -= matched
        if not remaining:
            break
        candidates.remove(best)
    selected.sort(key=lambda pair: pair[0].chunk.start + pair[0].chunk.text.index(pair[1]))
    refs = [source(h, quote) for h, quote in selected]
    lines = []
    for _, quote in selected:
        label = re.fullmatch(r"([^:\n]{1,60}):\s+([^\n]+)", quote)
        if label and not label[2].startswith("//"):
            lines.append(sentence(f"{label[1]} is {label[2]}"))
        else:
            lines.append(quote if len(terms(query)) == 1 else sentence(quote))
    return " ".join(lines), refs


def compose(query, hits, limit):
    request = intent(query)
    if request and hits[0].chunk.source == "Upload":
        return focused_answer(query, hits, *request)
    return prose_answer(query, hits, limit)
