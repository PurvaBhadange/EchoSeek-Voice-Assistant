import React, { useState } from "react";
import { Compass, Search, ArrowRight } from "lucide-react";
import { api } from "./apiConfig";
import { Source } from "./Results";
export default function VectorExplorer({ options, revision }) {
  const [response, setResult] = useState(null);
  const result = response?.revision === revision ? response : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function search(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    const form = new FormData(e.currentTarget);
    try {
      setResult({
        revision,
        ...(await api("search", {
          method: "POST",
          body: {
            query: form.get("q"),
            top_k: +form.get("k"),
            score_threshold: +form.get("min"),
          },
        })),
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="explorer stack">
      <div className="zone">
        <Compass /> Sunlit shallows
      </div>
      <h2 id="explore-title">
        Explore <em>passages.</em>
      </h2>
      <p>
        Find related passages across your files and the shared library. Compare
        them by meaning and exact keywords.
      </p>
      <form className="stack finder" onSubmit={search}>
        <div className="question">
          <Search />
          <input
            required
            minLength="2"
            maxLength="1000"
            name="q"
            aria-label="Search phrase"
            placeholder="Search a topic or phrase…"
          />
          <button
            aria-label="Search"
            type="submit"
            className="primary"
            disabled={busy}
          >
            <ArrowRight />
          </button>
        </div>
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
      </form>
      {busy && <p role="status">Searching…</p>}
      {error && <p role="alert">{error}</p>}
      {result && (
        <div className="card" aria-live="polite">
          <h3>
            {result.total_hits} {result.total_hits === 1 ? "match" : "matches"}{" "}
            for “{result.query}”
          </h3>
          {!result.hits.length && (
            <p>
              Try a more specific term, lower the minimum similarity or add a
              source in Library.
            </p>
          )}
          {result.hits.map((h) => (
            <Source key={h.chunk_id} hit={h} />
          ))}
        </div>
      )}
    </div>
  );
}
