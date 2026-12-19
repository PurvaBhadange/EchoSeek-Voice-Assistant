"""Split by source offsets so punctuation and multilingual text survive unchanged."""

import re

from pydantic import BaseModel, ConfigDict, Field, HttpUrl


class Document(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    id: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=180)
    text: str = Field(min_length=1, max_length=100_000)
    source: str
    language: str = "und"
    url: HttpUrl | None = None
    query: str = ""


class Chunk(BaseModel):
    chunk_id: str
    passage_id: str
    title: str
    source: str
    language: str
    text: str
    url: HttpUrl | None = None
    start: int


BOUNDARY = re.compile(r"(?<=[.!?।॥。！？])\s+|\n+")
SPACE = re.compile(r"\s+")


def split_document(doc: Document, size: int, overlap: int, fits):
    start = 0
    while start < len(doc.text):
        end = min(start + size, len(doc.text))
        while not fits(doc.text[start:end]):
            end = start + (end - start) // 2
            if end <= start:
                raise ValueError("Embedding token limit too small")
        if end < len(doc.text):
            midpoint = start + (end - start) // 2
            for pattern in (BOUNDARY, SPACE):
                matches = list(pattern.finditer(doc.text, midpoint, end))
                if matches:
                    end = matches[-1].end()
                    break
        part = doc.text[start:end].rstrip()
        if part:
            yield Chunk(
                chunk_id=f"{doc.id}:{start}",
                passage_id=doc.id,
                title=doc.title,
                text=part,
                language=doc.language,
                source=doc.source,
                url=doc.url,
                start=start,
            )
        if end == len(doc.text):
            break
        # Prefer complete words in the overlap. Always advance on unbroken input.
        boundary = SPACE.search(doc.text, max(start + 1, end - overlap), end) if overlap else None
        start = boundary.end() if boundary else end
        while start < len(doc.text) and doc.text[start].isspace():
            start += 1
