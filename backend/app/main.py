import logging
import re
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from hashlib import sha256
from secrets import compare_digest
from time import monotonic, perf_counter

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from app.api.pipeline import router
from app.config import ROOT, Settings
from app.core.embedding import MODEL, REVISION, EmbeddingEngine
from app.core.harness import Pipeline
from app.core.vector_store import Store
from app.services.whisper import MODEL as WHISPER_MODEL
from app.services.whisper import Whisper


def create_app(settings=None, engine=None, transport=None):
    cfg = settings or Settings()

    @asynccontextmanager
    async def lifespan(app):
        encoder = engine or await run_in_threadpool(EmbeddingEngine)
        store = await run_in_threadpool(Store, cfg, encoder)
        app.state.whisper = None
        if cfg.whisper_enabled:
            try:
                app.state.whisper = await run_in_threadpool(Whisper)
            except (OSError, RuntimeError, ImportError, ValueError, httpx.HTTPError) as exc:
                # Keep text search usable if the optional speech model is missing.
                logging.getLogger(__name__).warning("Whisper unavailable (%s)", type(exc).__name__)
        async with httpx.AsyncClient(
            transport=transport, timeout=httpx.Timeout(12, connect=4)
        ) as client:
            app.state.pipeline = Pipeline(cfg, store, client)
            yield

    app = FastAPI(title="EchoSeek", version="0.2.0", lifespan=lifespan)
    windows = defaultdict(deque)

    @app.middleware("http")
    async def limit_and_authorize(request: Request, call_next):
        request.state.start = perf_counter()

        def reject(code, msg):
            return JSONResponse({"detail": msg}, status_code=code)

        if request.url.path.startswith("/api/v1/"):
            now = monotonic()
            host = request.client.host if request.client else "unknown"
            if len(windows) > 2048:
                for key in list(windows):
                    if not windows[key] or windows[key][-1] <= now - 60:
                        del windows[key]
                if len(windows) > 2048 and host not in windows:
                    return reject(429, "Too many requests")
            window = windows[host]
            while window and window[0] <= now - 60:
                window.popleft()
            if len(window) >= cfg.requests_per_minute:
                return reject(429, "Request limit reached. Retry in a minute.")
            window.append(now)
            if cfg.access_key and not compare_digest(
                request.headers.get("authorization", "").encode(),
                ("Bearer " + cfg.access_key.get_secret_value()).encode(),
            ):
                return reject(401, "Enter the server access key")
            token = request.headers.get("x-workspace-token", "")
            if not re.fullmatch("[0-9a-f]{64}", token):
                return reject(401, "A random 32-byte workspace token is required")
            request.state.owner = sha256(token.encode()).hexdigest()
            if cfg.user_keys:
                # Map authenticated credentials to a stable account. A client cannot
                # select another user's account by substituting a workspace token.
                auth = request.headers.get("authorization", "").encode()
                account = next(
                    (
                        name
                        for name, key in cfg.user_keys.items()
                        if compare_digest(auth, ("Bearer " + key.get_secret_value()).encode())
                    ),
                    None,
                )
                if account is None:
                    return reject(401, "Enter your personal access key")
                request.state.owner = "account:" + sha256(account.encode()).hexdigest()
            if request.method == "POST":
                # Bound actual bytes before multipart decoding, including chunked requests.
                limit = 5 * 1024**2 if request.url.path.endswith("/ingest") else 1024**2
                body = bytearray()
                async for chunk in request.stream():
                    if len(body) + len(chunk) > limit:
                        return reject(413, "Request exceeds the size limit")
                    body.extend(chunk)
                # BaseHTTPMiddleware replays cached request bodies to FastAPI.
                request._body = bytes(body)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type", "Authorization", "X-Workspace-Token"],
    )

    @app.get("/api/health")
    def health(request: Request):
        pipeline = getattr(request.app.state, "pipeline", None)
        base = pipeline.store.base if pipeline else None
        ready = bool(base and base.index.ntotal == len(base.chunks) > 0)
        return JSONResponse(
            {
                "status": "ready" if ready else "empty",
                "embedding_model": MODEL,
                "revision": REVISION,
                "requires_key": bool(cfg.access_key or cfg.user_keys),
                "web_hosts": cfg.web_hosts,
                "personal_keys": bool(cfg.user_keys),
                "document_model": cfg.ollama_model
                if cfg.ollama_url and cfg.ollama_summaries
                else None,
                "general_model": cfg.ollama_model if cfg.ollama_url else None,
                "gemini_model": cfg.gemini_model if cfg.gemini_api_key else None,
                "whisper_model": WHISPER_MODEL
                if getattr(request.app.state, "whisper", None)
                else None,
                "sarvam_model": cfg.sarvam_model if cfg.sarvam_api_key else None,
                "top_k": cfg.top_k,
                "score_threshold": cfg.score_threshold,
                "corpus": sorted({d.source for d in pipeline.store.docs}) if pipeline else [],
                "demo": cfg.corpus.resolve() == ROOT / "data/sample/demo.json",
                "passages": len(base.chunks) if base else 0,
            },
            status_code=200 if ready else 503,
        )

    app.include_router(router)
    return app


app = create_app()
