"""One retrieval pass per request. All times are observed wall-clock milliseconds."""

import asyncio
from datetime import UTC, datetime
from time import perf_counter
from uuid import uuid4

from app.core.answers import compose
from app.core.guardrails import AMBIGUOUS, BLOCKED, supports_question, validated_sources
from app.core.profiles import profile_answer
from app.services.llm_service import general_answer, generate
from app.services.providers import ProviderError
from starlette.concurrency import run_in_threadpool


def elapsed(start):
    return round((perf_counter() - start) * 1000, 3)


class Pipeline:
    def __init__(self, settings, store, client):
        self.settings = settings
        self.store = store
        self.client = client

    async def retrieve(
        self, owner, query, k, threshold, latency, document_id=None, answering=False
    ):
        if not self.store.engine.fits(query, "query"):
            raise ValueError("Question exceeds 512 tokens. Please shorten it.")
        start = perf_counter()
        v = await run_in_threadpool(self.store.engine.embed_query, query)
        latency["embedding_ms"] = elapsed(start)
        start = perf_counter()
        hits = await run_in_threadpool(
            self.store.search, owner, v, k, threshold, document_id, query, answering
        )
        latency["vector_search_ms"] = elapsed(start)
        return hits

    async def run(
        self,
        owner,
        query,
        k,
        threshold,
        start,
        mode="text",
        stt_ms=None,
        use_gemini=False,
        document_id=None,
        answer_mode="documents",
    ):
        latency = {"stt_ms": stt_ms, "embedding_ms": None, "vector_search_ms": None, "llm_ms": None}
        result = {
            "id": uuid4().hex,
            "timestamp": datetime.now(UTC).isoformat(),
            "query": query,
            "type": mode,
            "sources": [],
            "latency": latency,
            "is_grounded": False,
            "model": None,
            "transcript": query if mode != "text" else None,
        }
        if BLOCKED.search(query):
            result.update(
                answer="Please ask a question about the indexed material.", mode="blocked"
            )
        elif answer_mode == "general":
            # No retrieval, document context, external fallback or prior messages.
            began = perf_counter()
            answer = await general_answer(self.client, self.settings, query)
            result.update(mode="general", answer=answer, model=self.settings.ollama_model)
            latency["llm_ms"] = elapsed(began)
        elif AMBIGUOUS.fullmatch(query):
            result.update(answer="Which person, place or topic do you mean?", mode="clarify")
        else:
            hits = await self.retrieve(
                owner, query, k, threshold, latency, document_id, answering=True
            )
            result.update(
                answer="I couldn't find enough evidence. Try a more specific question or add a document.",
                mode="no_evidence",
            )
            if hits:
                await self.respond(result, hits, use_gemini, k)
        latency["total_ms"] = elapsed(start)
        if result["mode"] != "blocked":
            await run_in_threadpool(self.store.record, owner, result)
        return result

    async def respond(self, result, hits, use_gemini, k):
        if hits[0].profile:
            answer, refs = profile_answer(result["query"], hits)
            result.update(answer=answer, sources=refs, mode="composed")
            return
        ollama = bool(
            self.settings.ollama_url and self.settings.ollama_summaries and not use_gemini
        )
        if ollama or (use_gemini and self.settings.gemini_api_key):
            start = perf_counter()
            try:
                async with asyncio.timeout(50 if ollama else 25):
                    output = await generate(
                        self.client, self.settings, result["query"], hits, ollama=ollama
                    )
                if not output.answer:
                    return
                sources = validated_sources(output, hits)
                if sources and supports_question(result["query"], sources):
                    # Only a verbatim selection can be marked as extractive.
                    exact = any(output.answer == s["quote"] for s in sources)
                    result.update(
                        answer=output.answer,
                        model=self.settings.ollama_model if ollama else self.settings.gemini_model,
                        sources=sources,
                        is_grounded=exact,
                        mode="extract" if exact else "summary",
                    )
                    return
                result["notice"] = (
                    "Generated citations could not be verified. Using local document search."
                )
            except (ProviderError, TimeoutError):
                result["notice"] = "Generation unavailable. Using local document search."
            finally:
                result["latency"]["llm_ms"] = elapsed(start)
        answer, sources = compose(result["query"], hits, k)
        if answer and supports_question(result["query"], sources):
            exact = any(answer == ref["quote"] for ref in sources)
            result.update(
                answer=answer,
                mode="extract" if exact else "composed",
                is_grounded=exact,
                sources=sources,
            )
