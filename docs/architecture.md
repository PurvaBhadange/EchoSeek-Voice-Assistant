# Architecture and operations

## Request lifecycle

1. React submits text to `POST /api/v1/query`. EchoSeek dictation sends a 16 kHz mono signed 16-bit PCM WAV and language to `POST /api/v1/transcribe`. The server runs multilingual Whisper Base on CPU with voice activity detection and allows one transcription at a time. It returns an editable transcript without saving the audio or starting a search. Browser dictation uses the Web Speech API. Both paths wait for the user to submit the text. Sarvam mode sends multipart `file` and `language` to `POST /api/v1/voice-query` and runs the search immediately. Failed or empty transcription stops the request.
2. The backend enforces request size, workspace identity, rate and input limits. Common instruction overrides are filtered before retrieval. Simple context-dependent prompts ask for clarification. There is no implicit conversation memory.
3. A single multilingual E5 query vector searches the shared corpus and the current workspace. Each text uses the appropriate E5 prefix, mean pooling over an unpadded sequence and L2 normalization. FAISS inner product measures cosine similarity. The index uses the same [pinned model](../backend/app/core/embedding.py) for queries and passages.
4. Results below the configured floor are discarded. The default response quotes the highest-ranked passage. With `use_gemini=true` and a configured key, the service requests structured JSON. Each quote must occur in its identified retrieved chunk. Summaries are explicitly labelled. Quote checks cannot establish factual entailment.
5. SQLite stores the last 50 non-blocked requests per workspace. Raw audio is never stored in the application database. The request handler records stage timings and returns the response.

## Data and isolation

The shared JSON corpus is read and embedded at startup. The API stores extracted upload chunks, metadata and little-endian float32 vectors together in SQLite transactions. Each search creates a bounded FAISS snapshot of the current workspace. This trades some CPU time for consistent reads after concurrent changes. A model fingerprint mismatch stops startup. Reindex from the original documents into a new data directory when changing encoders.

`POST /api/v1/ingest` accepts one file or pasted text and optional `title` and `source_url`. `GET /api/v1/datasets` lists only the current workspace's uploads. `DELETE /api/v1/datasets/{doc_id}` removes an upload. `GET` and `DELETE` on `/api/v1/history` operate on the current workspace. `POST /api/v1/search` returns raw matching excerpts.

An optional `document_id` on `/query`, `/voice-query` or `/search` limits retrieval to one upload. The server skips the shared index and selects chunks using both the authenticated workspace and the document ID. A missing or inaccessible document yields the same error. The server never widens the search automatically.

The browser keeps a cryptographically random workspace token in local storage and the optional server key in session storage. The server hashes workspace tokens. Anyone with a token and the required server key can access that workspace. Clearing browser data can orphan a workspace. Shared browser profiles share a token. Keep database files, backups and tokens private. The database stores plaintext content. Use encrypted disks and control backup retention.

## Deploy a trusted single-instance service

1. Review [render.yaml](../render.yaml) before provisioning. It selects a paid Standard instance and a persistent disk. Confirm cost and capacity. The build downloads the pinned models and the server starts offline. Configure `ENVIRONMENT=production`, set a long random `ACCESS_KEY` outside source control and supply `CORS_ORIGINS` as a JSON list of exact HTTPS origins. Generate a key with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Share it only with authorized users.
2. Keep the database under the mounted `DATA_DIR`. Use one worker. The included deployment serves the demo corpus by default. To serve a licensed custom corpus, provision its JSON file on the persistent disk and set `CORPUS` to its absolute path. Never put user uploads in the frontend or build artifacts.
3. For Vercel, set the project root to `frontend` or use the root build manifest. Set `VITE_API_BASE_URL` to the HTTPS API origin before building. Without this variable the frontend uses same-origin paths, which require an API reverse proxy. Never place a secret in a Vite variable.
4. Check `/api/health` reports ready. Verify access control, search, ingestion, restart persistence, deletion and workspace isolation with non-sensitive fixtures. Test each configured live provider in the target region before promising availability or latency.
5. Back up SQLite with the SQLite backup API or stop writes before taking a copy. Test restore in a separate data directory. To roll back, restore the previous release with its matching database and model revision.

## Limits

The access key is shared by a trusted group. This release has no per-user login, recovery, identity management or tenant administration. Before opening an unrestricted public service, integrate authenticated user identity, account quotas, central rate limiting, isolated file parsing, retention policies and monitoring. The per-IP limiter is process-local. Configure trusted proxy handling in the host. Regex filters and citation checks alone cannot guarantee safe model output. Keep human review for consequential uses.
