import React, { useState } from "react";
import { api } from "./apiConfig";
import { Source } from "./Results";
export default function VectorExplorer({ options }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function search(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    const form = new FormData(e.currentTarget);
    try {
      setResult(
        await api("search", {
          method: "POST",
          body: {
            query: form.get("q"),
            top_k: +form.get("k"),
            score_threshold: +form.get("min"),
          },
        }),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="stack">
      <h2>Vector explorer</h2>
      <p>
        Inspect raw FAISS matches. Cosine similarity measures how closely a
        passage matches the question.
      </p>
      <form className="stack card" onSubmit={search}>
        <label>
          Search phrase
          <input required minLength="2" maxLength="1000" name="q" />
        </label>
        <div className="row">
          <label>
            Passages
            <input
              name="k"
              type="number"
              min="1"
              max="10"
              required
              defaultValue={options.top_k}
            />
          </label>
          <label>
            Minimum similarity
            <input
              name="min"
              type="number"
              min="0"
              max="1"
              step="0.01"
              required
              defaultValue={options.score_threshold}
            />
          </label>
        </div>
        <button className="primary" disabled={busy}>
          {busy ? "Searching…" : "Search"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div className="card">
          <h3>
            {result.total_hits} matches for “{result.query}”
          </h3>
          {result.hits.map((h) => (
            <Source key={h.chunk_id} hit={h} />
          ))}
        </div>
      )}
    </section>
  );
}
