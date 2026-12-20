import re

BLOCKED = re.compile(
    r"ignore\s+(?:all\s+)?(?:previous\s+)?instructions|reveal\s+(?:the\s+)?(?:secret|key|api|password)|system\s+prompt\s+override|bypass\s+safety\s+filter",
    re.IGNORECASE,
)
AMBIGUOUS = re.compile(
    r"^(?:(?:what|where|who|how)\s+(?:is|are|was|were)\s+(?:it|that|they|this|its(?:\s+\w+)?)|tell me more|what about it|explain (?:it|this)|वह क्या है|यह क्या है)[?.!।\s]*$",
    re.IGNORECASE,
)


# A topic match alone cannot establish a requested attribute.
ATTRIBUTES = tuple(
    re.compile(rf"\b(?:{pattern})\b", re.IGNORECASE)
    for pattern in (
        "ceo|chief executive officer",
        "founder[s]?|founded|established|co-founded",
        "salary|compensation|wages?|remuneration",
        "birthday|date of birth|born",
        "revenue|turnover",
    )
)
NUMBER = re.compile(r"\d+(?:[.,]\d+)*%?")


NEGATION = re.compile(r"\b(?:no|not|never|without|cannot)\b|n['’]t\b", re.IGNORECASE)
PROPER_NOUN = re.compile(r"\b[A-Z][a-zA-Z]{1,}\b")


def supports_question(query, sources):
    evidence = " ".join(ref["quote"] for ref in sources)
    return all(not pattern.search(query) or pattern.search(evidence) for pattern in ATTRIBUTES)


def validated_sources(answer, hits):
    """Verify quote provenance. This does not prove entailment of a paraphrase."""
    by_id = {hit.chunk.chunk_id: hit for hit in hits}
    sources = []
    for ref in answer.citations:
        hit = by_id.get(ref.chunk_id)
        if hit is None or ref.quote not in hit.chunk.text:
            return []
        sources.append(source(hit, ref.quote))
    evidence = " ".join(ref["quote"] for ref in sources)
    if set(NUMBER.findall(answer.answer)) - set(NUMBER.findall(evidence)):
        return []
    if bool(NEGATION.search(answer.answer)) != bool(NEGATION.search(evidence)):
        return []
    # Reject new names even when a provider attached a real, unrelated quote.
    words = set(re.findall(r"\w+", evidence.casefold()))
    for name in PROPER_NOUN.findall(answer.answer):
        if name.casefold() not in words and name not in {
            "The",
            "In",
            "It",
            "They",
            "According",
            "A",
            "This",
        }:
            return []
    return sources


def source(hit, quote):
    c = hit.chunk
    return {
        "chunk_id": c.chunk_id,
        "passage_id": c.passage_id,
        "title": c.title,
        "source": c.source,
        "quote": quote,
        "url": str(c.url) if c.url else None,
        "score": round(hit.score, 4),
        "keyword_rank": hit.keyword_rank,
        "language": c.language,
    }
