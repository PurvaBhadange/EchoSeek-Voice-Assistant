import asyncio
from time import perf_counter
from typing import Annotated, Literal
from uuid import uuid4

from app.core.chunker import Document
from app.core.doc_parser import extract_text_from_file_bytes
from app.core.embedding import DIM, MODEL
from app.core.guardrails import source
from app.core.harness import elapsed
from app.core.imports import webpage
from app.core.vector_store import DuplicateDocument
from app.services.providers import ProviderError
from app.services.stt_service import LANGUAGES, transcribe, validate_audio
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, ValidationError

router = APIRouter(prefix="/api/v1")


class Query(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    query: str = Field(min_length=2, max_length=1000)
    top_k: int | None = Field(None, ge=1, le=10)
    score_threshold: float | None = Field(None, ge=0, le=1)
    answer_mode: Literal["documents", "general"] = "documents"
    use_gemini: bool = False
    document_id: str | None = Field(None, pattern=r"^[0-9a-f]{32}$")
    input_mode: Literal["text", "browser", "whisper"] = "text"

    def options(self, settings, explore=False):
        threshold = (
            settings.score_threshold if self.score_threshold is None else self.score_threshold
        )
        if not explore:
            threshold = max(threshold, settings.score_threshold)
        return self.top_k or settings.top_k, threshold


async def answer(request, body, stt_ms=None):
    pipeline = request.app.state.pipeline
    if body.answer_mode == "general":
        if body.document_id or body.use_gemini:
            raise HTTPException(422, "General AI cannot use a selected file or Gemini")
        if not pipeline.settings.ollama_url:
            raise HTTPException(503, "General AI is unavailable. Choose Documents.")
    try:
        return await pipeline.run(
            request.state.owner,
            body.query,
            *body.options(pipeline.settings),
            request.state.start,
            "sarvam" if stt_ms is not None else body.input_mode,
            stt_ms,
            body.use_gemini,
            document_id=body.document_id,
            answer_mode=body.answer_mode,
        )
    except ProviderError:
        raise HTTPException(503, "General AI unavailable. Retry or choose Documents.") from None
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post("/query")
async def query(request: Request, body: Query):
    return await answer(request, body)


@router.post("/transcribe")
def transcribe_for_review(
    request: Request, file: Annotated[UploadFile, File()], language: str = Form("en-IN")
):
    """Transcribe on this server without starting a search or saving history."""
    recognizer = request.app.state.whisper
    if recognizer is None:
        raise HTTPException(503, "EchoSeek dictation is unavailable. Choose another input method.")
    if language not in LANGUAGES:
        raise HTTPException(422, "Choose a supported language")
    try:
        pcm = validate_audio(file.file.read())
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    start = perf_counter()
    try:
        text = recognizer.transcribe(pcm, language)
    except BlockingIOError as exc:
        raise HTTPException(503, "EchoSeek dictation is busy. Please try again.") from exc
    except (RuntimeError, ValueError) as exc:
        raise HTTPException(503, "Could not transcribe this recording. Please try again.") from exc
    if not 2 <= len(text) <= 1000:
        raise HTTPException(422, "No clear speech detected. Please record a short question.")
    return {"transcript": text, "stt_ms": elapsed(start)}


@router.post("/voice-query")
async def voice(
    request: Request,
    file: Annotated[UploadFile, File()],
    language: str = Form("en-IN"),
    top_k: int | None = Form(None, ge=1, le=10),
    score_threshold: float | None = Form(None, ge=0, le=1),
    answer_mode: Literal["documents", "general"] = Form("documents"),
    use_gemini: bool = Form(False),
    document_id: str | None = Form(None, pattern=r"^[0-9a-f]{32}$"),
):
    pipeline = request.app.state.pipeline
    if language not in LANGUAGES:
        raise HTTPException(422, "Choose a supported language")
    audio = await file.read()
    try:
        validate_audio(audio)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    if not pipeline.settings.sarvam_api_key:
        raise HTTPException(
            503, "Sarvam is unavailable. Use browser dictation or type your question."
        )
    start = perf_counter()
    try:
        async with asyncio.timeout(25):
            text = await transcribe(pipeline.client, pipeline.settings, audio, language)
    except (ProviderError, TimeoutError) as exc:
        raise HTTPException(502, "Transcription failed. Try again or type your question.") from exc
    if not 2 <= len(text) <= 1000:
        raise HTTPException(422, "No usable transcript. Please record a clear, short question.")
    return await answer(
        request,
        Query(
            query=text,
            answer_mode=answer_mode,
            top_k=top_k,
            score_threshold=score_threshold,
            use_gemini=use_gemini,
            document_id=document_id,
        ),
        elapsed(start),
    )


@router.post("/search")
async def search(request: Request, body: Query):
    pipeline = request.app.state.pipeline
    if body.answer_mode != "documents":
        raise HTTPException(422, "Search only supports documents")
    latency = {}
    try:
        hits = await pipeline.retrieve(
            request.state.owner,
            body.query,
            *body.options(pipeline.settings, True),
            latency,
            document_id=body.document_id,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return {
        "query": body.query,
        "hits": [source(h, h.chunk.text) for h in hits],
        "total_hits": len(hits),
        "latency": latency,
    }


@router.get("/history")
def history(request: Request):
    items = request.app.state.pipeline.store.history(request.state.owner)
    return {"history": items, "total_queries": len(items)}


@router.delete("/history")
def clear_history(request: Request):
    request.app.state.pipeline.store.clear(request.state.owner)
    return {"status": "cleared"}


@router.get("/datasets")
def datasets(request: Request):
    store = request.app.state.pipeline.store
    docs = store.documents(request.state.owner)
    base = len(store.base.chunks) if store.base else 0
    return {
        "documents": docs,
        "base_chunks": base,
        "total_chunks": base + sum(d["chunks"] for d in docs),
        "dimension": DIM,
        "embedding_model": MODEL,
        "corpus": sorted({d.source for d in store.docs}),
        "examples": [d.query for d in store.docs if d.query][:6],
    }


@router.post("/ingest", status_code=201)
def ingest(
    request: Request,
    file: Annotated[UploadFile | None, File()] = None,
    title: str = Form("", max_length=180),
    text: str = Form("", max_length=100_000),
    fetch_page: bool = Form(False),
    language: str = Form("en-IN"),
    source_url: Annotated[HttpUrl | None, Form()] = None,
):
    if file and file.size and file.size > 4 * 1024**2:
        raise HTTPException(413, "Choose a file up to 4 MiB")
    if sum([bool(file), bool(text.strip()), fetch_page]) != 1:
        raise HTTPException(422, "Provide one file or pasted text")
    try:
        content = text
        if fetch_page:
            content = webpage(source_url, request.app.state.pipeline.settings.web_hosts)
        elif file and (file.filename or "").lower().endswith(".wav"):
            content = transcribe_for_review(request, file, language)["transcript"]
        elif file:
            content = extract_text_from_file_bytes(file.filename, file.file.read())
        doc = Document(
            id=uuid4().hex,
            title=title.strip()
            or (file.filename if file else source_url.host if fetch_page else "Pasted text"),
            text=content,
            source="Upload",
            url=source_url,
        )
        count = request.app.state.pipeline.store.ingest(request.state.owner, doc)
    except DuplicateDocument as exc:
        raise HTTPException(409, str(exc)) from exc
    except ValidationError as exc:
        raise HTTPException(422, "Check document title, URL and text length") from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return {"id": doc.id, "title": doc.title, "chunks_added": count}


@router.delete("/datasets/{doc_id}")
def delete(request: Request, doc_id: str):
    if not request.app.state.pipeline.store.delete(request.state.owner, doc_id):
        raise HTTPException(404, "Document not found")
    return {"status": "deleted"}
