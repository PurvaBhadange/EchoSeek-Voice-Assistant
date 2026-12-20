# Architecture and operations

## How to explain EchoSeek

A user asks “Where did I use Python?” The server first identifies whose documents it may read. It compares the question to passages in two ways. BM25 rewards specific words and identifiers, while multilingual E5 can recognize a paraphrase or a question in another language. FAISS finds similar vectors. A simple formula combines the rankings. The answer includes the supporting text. A short lookup such as `Python` quotes the nearby project lines in a long upload, avoiding unrelated text further away.

- **Retrieval** uses an inverted index (term to passage counts) and FAISS. Each returns up to `max(32, 4 × k)` candidates per search pool. All must pass the cosine floor, including keyword candidates. A high floor can hide exact matches. Explore allows a lower floor for inspection.
- **Fusion** adds `1 / (3 + semantic rank)` and `weight / (3 + keyword rank)`. Ranks start at one. Missing keyword matches contribute zero. One or two terms get weight 1.2. Longer questions get 0.25 so incidental matches are less likely to override meaning. These are development heuristics, not probabilities. See [hybrid.py](../backend/app/core/hybrid.py).
- **Generation** is optional. In document mode Ollama can produce a structured answer and supporting quotes. EchoSeek checks that each quote occurs in the referenced passage. A malformed response or invalid citation falls back to local answer composition. An explicit empty answer means insufficient evidence. This is retrieval-augmented generation. Direct quotation alone does not need a language model.
- **General AI** uses `answer_mode=general` and skips both indexes. It sends the current question and system instruction to the configured Ollama server. The API rejects a document selection or Gemini request in this mode. It never switches modes after an unsuccessful lookup. General responses have no document citations and are stored in the account's history.
- **Persistence** uses SQLite for one service instance. The bounded workspace snapshot and single-process limits keep setup small. Measure memory, throughput and retrieval quality before introducing another database or a neural reranker.

## Request lifecycle

1. React submits text to `POST /api/v1/query`. EchoSeek dictation sends a 16 kHz mono signed 16-bit PCM WAV and language to `POST /api/v1/transcribe`. The server runs multilingual Whisper Base on CPU with voice activity detection and allows one transcription at a time. It returns an editable transcript without saving the audio or starting a search. Browser dictation uses the Web Speech API. Both paths wait for the user to submit the text. Sarvam mode sends multipart `file` and `language` to `POST /api/v1/voice-query` and runs the search immediately. Failed or empty transcription stops the request.
2. The backend enforces request size, workspace identity, rate and input limits. Common instruction overrides are filtered before retrieval. Simple context-dependent prompts ask for clarification. There is no implicit conversation memory.
3. In document mode a single multilingual E5 query vector searches the shared corpus and the current workspace. Each text uses the appropriate E5 prefix, mean pooling over an unpadded sequence and L2 normalization. FAISS inner product measures cosine similarity. The index uses the same [pinned model](../backend/app/core/embedding.py) for queries and passages.
4. BM25 and semantic ranking use the same access scope. Results below the configured floor are discarded. The default response uses local answer composition with verbatim citations. With `use_gemini=true` and a configured key, the service requests structured JSON. Each quote must occur in its identified retrieved chunk. Summaries are explicitly labelled. Quote checks cannot establish factual entailment.
5. SQLite stores the last 50 non-blocked requests per workspace. Raw audio is never stored in the application database. The request handler records stage timings and returns the response.

## Data and isolation

The shared JSON corpus is read and embedded at startup. The API stores extracted upload chunks, metadata and little-endian float32 vectors together in SQLite transactions. Each search creates a bounded FAISS snapshot of the current workspace. This trades some CPU time for consistent reads after concurrent changes. A model fingerprint mismatch stops startup. Reindex from the original documents into a new data directory when changing encoders.

`POST /api/v1/ingest` accepts one file, pasted text or an explicitly requested page import (`fetch_page=true` with `source_url`) and optional `title` and `source_url`. `GET /api/v1/datasets` lists only the current workspace's uploads. `DELETE /api/v1/datasets/{doc_id}` removes an upload. `GET` and `DELETE` on `/api/v1/history` operate on the current workspace. `POST /api/v1/search` returns raw matching excerpts.

An optional `document_id` on `/query`, `/voice-query` or `/search` limits retrieval to one upload. The server skips the shared index and selects chunks using both the authenticated workspace and the document ID. A missing or inaccessible document yields the same error. The server never widens the search automatically.

With `USER_KEYS`, each account has a separate key. A valid browser token is still required for protocol compatibility, but only the authenticated account ID determines document and history ownership. Keep each ID unique and stable, rotate its key to revoke access and never reassign the ID. Switching from legacy browser workspaces does not migrate their files. Re-import authorized originals. This is administrator-managed access for a trusted group. It has no public signup, password reset or per-user encryption.

In legacy mode the browser keeps a cryptographically random workspace token in local storage and the optional server key in session storage. The server hashes workspace tokens. Anyone with a token and the required server key can access that workspace. Clearing browser data can orphan a workspace. Shared browser profiles share a token. Keep database files, backups and tokens private. The database stores plaintext content. Use encrypted disks and control backup retention.

## Run on a server without a developer laptop

Use a Linux host with Docker Compose, persistent storage and enough CPU and RAM for the selected models. The software requires no paid inference API. Free hosting capacity and uptime depend on the host. This setup does not provision infrastructure or change the frontend domain.

1. Copy `.env.example` to `.env` on the host. Generate a fresh key per user with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Set `USER_KEYS` to a JSON object mapping names to those values. Leave `ACCESS_KEY`, Gemini and Sarvam secrets blank. Use the existing frontend's exact HTTPS origin in `CORS_ORIGINS`. Keep secrets out of Git.
2. Run `docker compose up -d --build` and then `docker compose exec ollama ollama pull qwen2.5:1.5b`. Compose connects the API to Ollama by its private service name. The [default model](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) uses Apache 2.0. Review license terms for replacements. Model downloads require internet on first use. Volumes keep model caches and the library across restarts.
3. Check `http://127.0.0.1:8000/api/health` from the server and send a general question to test inference. The health response reports the configured model name, not its readiness. Keep Ollama private. Proxy the API through HTTPS on your existing host. Use the existing frontend API base setting. Do not expose the raw container ports.
4. Limit resource usage and network access at the host. For web import enable only operator-approved public HTTPS hosts with trusted DNS and block private network destinations at egress. No redirects, arbitrary ports or credentials are supported. Static HTML only, up to 2 MB. Captions require a user-provided file or pasted transcript. No YouTube login or automatic media download is involved.
5. The image includes English and Hindi OCR. Only image-only PDF pages with embedded objects trigger OCR. Prefer smaller files. Before accepting untrusted uploads at scale, isolate parsing jobs, add memory quotas and monitor processing failures.

## Existing Render configuration (optional, paid)

1. Review [render.yaml](../render.yaml) before provisioning. It selects a paid Standard instance and a persistent disk. Confirm cost and capacity. The build downloads the pinned models and the server starts offline. Configure `ENVIRONMENT=production`, set a long random `ACCESS_KEY` outside source control and supply `CORS_ORIGINS` as a JSON list of exact HTTPS origins. Generate a key with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Share it only with authorized users.
2. Keep the database under the mounted `DATA_DIR`. Use one worker. The included deployment serves the demo corpus by default. To serve a licensed custom corpus, provision its JSON file on the persistent disk and set `CORPUS` to its absolute path. Never put user uploads in the frontend or build artifacts.
3. For Vercel, set the project root to `frontend` or use the root build manifest. Set `VITE_API_BASE_URL` to the HTTPS API origin before building. Without this variable the frontend uses same-origin paths, which require an API reverse proxy. Never place a secret in a Vite variable.
4. Check `/api/health` reports ready. Verify access control, search, ingestion, restart persistence, deletion and workspace isolation with non-sensitive fixtures. Test each configured live provider in the target region before promising availability or latency.
5. Back up SQLite with the SQLite backup API or stop writes before taking a copy. Test restore in a separate data directory. To roll back, restore the previous release with its matching database and model revision.

## Limits

The legacy Render settings share one server key. Personal keys can be configured instead. Recovery and tenant administration remain manual. Before opening an unrestricted public service, integrate authenticated user identity, account quotas, central rate limiting, isolated file parsing, retention policies and monitoring. The per-IP limiter is process-local. Configure trusted proxy handling in the host. Regex filters and citation checks alone cannot guarantee safe model output. Keep human review for consequential uses.

## Personal questions and project evidence

Ask excludes shared examples for recognized first-person questions. For English questions about personal experience, project lists or a named technology stack, it looks for supporting roles or project descriptions in the authorized uploads. It reconstructs overlapping lines within each file, selects up to 16 distinct excerpts and scores them with the same E5 model and similarity floor. A project heading and its tool list can then compete as a unit. Each returned excerpt has a source ID based on the file and starting character offset. Existing uploads work without reindexing.

These patterns depend on the wording and extracted layout. They can miss unconventional headings, synonyms or broken PDF lines. No matching evidence produces an insufficient-evidence response. Explore still searches entire chunks using the hybrid ranking, including shared examples when no file is selected.


## Local document answers

When no generator is enabled, Ask selects sentences from the best matching document. It extends cut sentences using contiguous offsets from that upload, then selects up to three sentences that cover distinct query terms, within the requested passage limit. It reads them in document order. Project answers pair headings with nearby technology lists or stated goals. A broad question about a single project can return several candidates and ask which one the reader meant. Include the name in the next question because retrieval is stateless.

The API uses `extract` for a verbatim answer and `composed` for a locally formatted answer. Both retain exact quotes under `sources`. The existing `is_grounded` flag reports verbatim equality. Local formatting is deterministic and does not reason over unrelated documents or generate free-form interpretations. Configure server-side Ollama summaries or opt into Gemini for model synthesis. Explore continues to return raw matches.
