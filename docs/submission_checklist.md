# Evaluation and release checks

## Reproducible checks

| Check | Evidence to collect |
| --- | --- |
| Installation | Run the README setup on a clean checkout. Verify readiness and an index with at least one passage. |
| Model consistency | Run the real E5 regression test and verify expected top passages in English and Hindi. |
| Corpus identity | Record the selected JSON file, source revision, language and number of unique queries. |
| Provider quality | Run consented recordings with reference transcripts per language and compare word or character error rates. Check answers against the displayed sources. |
| Persistence | Upload two documents, restart, confirm retrieval, then delete one. Verify a second profile cannot see either upload or history. |
| Latency | Record hardware, region, concurrency, model, corpus, response mode, cache state, sample count, failures and percentiles. |
| Deployment | Check HTTPS, exact allowed origins, persistent storage, secret handling, restore and rollback. |

## Retrieval

`python scripts/evaluate_retrieval.py` reports top-k hit rate, mean reciprocal rank and false positives from actual results. A positive query succeeds if any labelled passage appears in the top k. A negative query counts as a false positive if any hit survives filtering. Missing groups produce null metrics.

The bundled questions are regression examples. The threshold was chosen using this small demo, so these results cannot predict performance on new documents. For MSMARCO-XI the evaluator groups selected passages by translated query. An evaluation on only selected passages lacks the full set of distractors. Use a separate held-out corpus with realistic distractors and unanswerable questions before claiming general retrieval quality.

## Latency

`python scripts/benchmark_latency.py` measures one warm-up followed by sequential requests through the in-process FastAPI client. The default measures text retrieval without external services. `--live` enables Gemini and `--live --wav PATH` also uses Sarvam. No audio or transcript leaves the server in the default benchmark. The script reports observed P50, P70, P95, P99 and sample maximum for each executed stage. Skipped stages have no timing. Inspect the outcomes for fallbacks.

The API pipeline timer starts at request handling and stops after answer selection and citation checks. The HTTP timer includes history storage and response serialization. Neither measures microphone recording, browser dictation, public network transit or rendering. EchoSeek dictation returns its own transcription time in the separate transcription response before the user reviews and submits text. Measure user-perceived time separately in the deployed browser. Sub-200 ms end-to-end voice latency remains unverified.
