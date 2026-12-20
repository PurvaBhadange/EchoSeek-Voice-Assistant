import re

BLOCKED = re.compile(
    r"ignore\s+(?:all\s+)?(?:previous\s+)?instructions|reveal\s+(?:the\s+)?(?:secret|key|api|password)|system\s+prompt\s+override|bypass\s+safety\s+filter",
    re.IGNORECASE,
)
AMBIGUOUS = re.compile(
    r"^(?:(?:what|where|who|how)\s+(?:is|are|was|were)\s+(?:it|that|they|this|its(?:\s+\w+)?)|tell me more|what about it|explain (?:it|this)|वह क्या है|यह क्या है)[?.!।\s]*$",
    re.IGNORECASE,
)


def validated_sources(answer, hits):
    """Verify quote provenance. This does not prove entailment of a paraphrase."""
    by_id = {hit.chunk.chunk_id: hit for hit in hits}
    sources = []
    for ref in answer.citations:
        hit = by_id.get(ref.chunk_id)
        if hit is None or ref.quote not in hit.chunk.text:
            return []
        sources.append(source(hit, ref.quote))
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
