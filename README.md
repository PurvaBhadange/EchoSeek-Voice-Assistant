# EchoSeek

Ask questions by text or voice, inspect the passages behind each match and add your own documents. EchoSeek combines semantic search with keyword ranking on a Python server. **Documents only** builds an answer from source sentences or structured entries and keeps verbatim evidence under Sources. **General AI** uses a separately configured Ollama model without access to the library. The [backend guide](docs/architecture.md) explains the choices and a server setup without paid APIs.

**Scope** — This configuration targets a single server for a trusted group. The [bundled library](data/sample/README.md) contains 92 source-linked passages covering 46 topics in English and Hindi. The [MSMARCO-XI importer](#use-msmarco-xi) loads a separate, genuine validation subset. Search works across languages, but direct excerpts always retain their source language.

## Run locally

Use Python 3.12, Node 24 and a recent Chromium browser. Run these commands from the repository root.

```sh
python -m venv .venv
# macOS or Linux
source .venv/bin/activate
# Windows PowerShell users run .\.venv\Scripts\Activate.ps1 instead
python -m pip install -r requirements.txt
npm --prefix frontend ci
python scripts/start_dev.py
```

Open [localhost:5173](http://localhost:5173). The API listens on port 8000. The first start downloads pinned multilingual E5 and Whisper Base model files from Hugging Face. Allow time for the download and indexing. Set `HF_HUB_OFFLINE=1` after the first successful load for offline search. If port 8000 is taken, use `python scripts/start_dev.py --port 8765`.

Use **Add document** to upload a file or paste your notes. Choose **Ask this document** once it is indexed. The file name above the input shows which document EchoSeek will search. Remove the selection with the × button to include the shared collection and all your uploads again. To revisit a document, choose **Library** and then **Search this file**.

Scroll down from **Ask** or use the top navigation. A single camera follows the scroll position underwater. Ten 3D koi with seven scale patterns swim at different depths. Their spines follow each turn and their fins move independently. Shoals, sunbeams, bubbles and light on the stones keep moving while you read. Mouse-wheel steps ease into place. Touch, keyboard and small trackpad gestures keep native scrolling. Move the pointer or tap near a koi to startle it. **Explore** compares passages below the lily pads. **History** shows the latest three questions beside the roots. Open an entry for its answer and sources, or select **Show more** for older entries. **Library** keeps uploads and document search together at the pond floor. **Back to the surface** returns to the question box. Drafts stay in place as you scroll. Moving to another section cancels an active recording.

On **Ask**, move the cursor or drag a finger across the pond to leave a wake. Waves bend the view of the pond and the koi while the controls stay still. A tap or the start of speech scatters the fish. The water uses WebGL 2 when available and switches to Canvas 2D on slower devices. EchoSeek and Sarvam modes use a local volume detector on the existing recording stream, so loud background sounds can also trigger ripples. Browser dictation uses the browser’s speech events or first transcript. The pond never requests microphone access on its own. The pond automatically follows the device’s reduced-motion setting.

For a first search without uploading a document, choose a question from **Try the sample library**. Use **Listen** to hear the result with a browser voice. Expand **Sources** to inspect the retrieved text and follow a source link when available.

Try “Where is Goa located in India?” and “गोवा भारत के किस तट पर स्थित है?” Both should retrieve the geography of Goa in the language of the question. Try “What is the population of Tokyo?” to check the insufficient-evidence response on the demo collection.

- **Ask** defaults to EchoSeek dictation when recording and Whisper are available. Tap the mic, speak for up to 30 seconds, then tap Stop. The server transcribes the audio with Whisper without sending it to a third-party speech API. Review the text and press the arrow to search. You can also type, select Browser dictation or choose Sarvam if configured. Browser speech support and voices depend on the device. Microphone access requires HTTPS or localhost. The selected browser may send audio to its speech service.
- **Explore** shows cosine similarity and the keyword rank when available. Combined ranking determines the order. Adjusting its threshold only affects exploration. The API enforces an independent minimum for answers.
- **Library** supports pasted text, UTF-8 TXT, MD, JSON, CSV, TSV, text-based PDF, DOCX and XLSX. Each upload is limited to 4 MiB in the UI, 100,000 extracted characters and 256 chunks. Each workspace can store 1,000 chunks. PNG, JPEG and up to three image-only PDF pages per upload use Tesseract and Poppler (included in Docker). Upload YouTube captions as VTT/SRT, or paste a transcript. WAV notes use Whisper and must be mono 16 kHz, 16-bit PCM, up to 30 seconds. Use the optional source URL to credit the original. To fetch an approved page instead, select the import checkbox.
- **History** holds up to 50 recent questions and results per workspace. Deleting a document does not erase previous answers. Clear history separately.

### If browser dictation stops with a network error

The browser's speech service may be unreachable even when the microphone works. When available, EchoSeek selects server dictation for the next recording. Any partial transcript remains editable. Tap the mic again to make a new recording. If EchoSeek dictation is missing, check for a non-empty `whisper_model` in `/api/health`, confirm HTTPS or localhost and check that the browser supports MediaRecorder.

### Use an existing Ollama installation on Windows

Run `ollama list` in PowerShell. For a local development session with an already installed Qwen 3B model, run the following in the activated Python environment at the repository root.

```powershell
$env:OLLAMA_URL = "http://127.0.0.1:11434"
$env:OLLAMA_MODEL = "qwen2.5:3b"
python scripts/start_dev.py
```

Open **Settings → Answer mode**. Ask the same question in each mode and compare the source labels. If the model is offline, document search still works. This local override is optional. The server configuration uses its own model and storage.

## Configure providers

Copy [.env.example](.env.example) to `.env` at the repository root and restart the backend after changes. Provider keys belong on the backend only.

| Setting | Behavior |
| --- | --- |
| `USER_KEYS` | JSON map from stable account IDs to individual random keys. Leave `ACCESS_KEY` blank when using personal keys. |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Private Ollama base URL and model tag. Default model is `qwen2.5:1.5b`. An empty URL disables General AI. |
| `OLLAMA_SUMMARIES` | Set true to send retrieved passages and the question to that Ollama server for document summaries. Defaults to false. |
| `WEB_HOSTS` | Trusted public hostnames such as `["docs.python.org"]`. Empty by default. |
| `WHISPER_ENABLED` | Defaults to false on the original 512 MiB Render service and true elsewhere. Set false to skip loading the server speech model on resource-limited hosts. No API key is needed. |
| `SARVAM_API_KEY` | Enables Sarvam on supported devices. Selecting it and stopping the recording sends up to 30 seconds of mono PCM WAV for transcription. |
| `GEMINI_API_KEY` and `GEMINI_MODEL` | Enable the Gemini switch in Settings. When enabled, questions and matching excerpts are sent to Google. Choose a model available to your account. |
| `TOP_K` and `SCORE_THRESHOLD` | Default to 3 and 0.80. Tune with labelled examples for your own corpus. |
| `CORPUS` and `DATA_DIR` | Shared JSON document list and persistent SQLite directory. Relative paths resolve from the project root. |
| `ENVIRONMENT`, `ACCESS_KEY` and `CORS_ORIGINS` | Production requires personal keys or one shared server key and explicit frontend origins. |

Ask selects relevant sentences and formats structured entries such as project stacks. Explore shows the original passages. Generated summaries include quotes checked against retrieved chunk IDs. The quotes establish provenance. They do not prove that a summary is correct. If provider output is invalid, EchoSeek labels the fallback and uses local answer composition. If no passage meets the threshold, the system skips Gemini. Common incomplete questions prompt clarification.

## Use MSMARCO-XI

Review the [dataset card and terms](https://huggingface.co/datasets/ai4bharat/MSMARCO-XI) before use or redistribution. Importing downloads the selected language’s full validation Parquet file to the local Hugging Face cache, about 462 MB for Hindi. The importer extracts only selected translated passages and records their language, query ID, original position and dataset revision. A failed import exits without replacing the active corpus.

```sh
python -m pip install pyarrow
python scripts/prepare_dataset_subset.py --language hi --limit 100
```

Set `CORPUS=data/runtime/msmarco-hi.json` in `.env` and restart. Use `--help` for other languages. The generated JSON stays out of Git. A custom corpus can follow [the demo schema](data/sample/demo.json). Keep IDs unique and include a query for evaluation.

## Verify

```sh
python scripts/start_dev.py --check
python -m pytest -q
ruff check backend/app scripts tests
python scripts/evaluate_retrieval.py
python scripts/evaluate_retrieval.py --examples
python scripts/benchmark_latency.py -n 30
npm --prefix frontend run build
```

For tests without downloading a model, use `python -m pytest -m "not model"`. For browser tests, start the local app with the demo corpus, Whisper enabled, `REQUESTS_PER_MINUTE=240` on the isolated test server and no provider credentials, then run the following in a second terminal.

```sh
cd frontend
npx playwright install chromium
npm test
```

Browser tests simulate speech errors, transcribe a synthetic recording through the actual EchoSeek server and intercept the Sarvam upload. Provider integration tests use HTTP mocks. For opt-in, billable live measurement with a consented recording, run `python scripts/benchmark_latency.py --live --wav sample.wav --language hi-IN -n 3`. This uses one additional warm-up request. Read [evaluation notes](docs/submission_checklist.md) before interpreting results.

## API and deployment

See [FastAPI documentation](http://localhost:8000/docs) and [deployment notes](docs/architecture.md). The public readiness endpoint is `GET /api/health`. Every `/api/v1/` request requires `X-Workspace-Token`, a random 32-byte value encoded as 64 lowercase hex characters. Keep it private and reuse it only within the same workspace. When authentication is configured, also send `Authorization: Bearer <personal-or-server-key>`. In personal mode the authenticated account determines ownership across browsers.

```python
import secrets
import httpx

headers = {"X-Workspace-Token": secrets.token_hex(32)}
response = httpx.post("http://localhost:8000/api/v1/query",
    headers=headers, json={"query": "What is FAISS?"}, timeout=60)
print(response.raise_for_status().json()["answer"])
```

**Upgrading** — The server no longer loads the old `data/embeddings` artifacts. Back up authorized source documents privately and re-ingest them through Library. The previous index did not track upload ownership. Review previous Git history before sharing the repository. Removing generated files from a branch leaves prior commits intact.
