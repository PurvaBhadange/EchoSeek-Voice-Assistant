import React, { useEffect, useState } from "react";
import { UploadCloud, Trash2 } from "lucide-react";
import { api } from "./apiConfig";
export default function DatasetIngestion({ onAsk }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [added, setAdded] = useState(null);
  const [file, setFile] = useState(null);
  const [text, setText] = useState("");
  async function load() {
    try {
      setData(await api("datasets"));
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  function choose(f) {
    if (!f) return;
    if (f.size > 4 * 1024 ** 2) {
      setError("Choose a file up to 4 MB.");
      return;
    }
    setFile(f);
    setText("");
    setError("");
  }
  async function upload(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = new FormData(form);
    if (file) body.set("file", file);
    else body.set("text", text);
    if (!body.get("source_url")) body.delete("source_url");
    setBusy(true);
    setError("");
    setNotice("");
    setAdded(null);
    try {
      const item = await api("ingest", { method: "POST", body });
      setNotice(item.title + " indexed");
      setAdded(item);
      setFile(null);
      setText("");
      form.reset();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id) {
    if (
      !confirm(
        "Delete this document? Previously saved answers remain in History until cleared.",
      )
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    setAdded(null);
    try {
      await api("datasets/" + id, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="stack">
      <h2>Library</h2>
      <p>
        Add a PDF, guide or note. Choose a file below to ask questions about
        just that document.
      </p>
      {data && (
        <p>
          {data.base_chunks} shared passages from {data.corpus.length} sources ·{" "}
          {data.total_chunks - data.base_chunks} uploaded passages
        </p>
      )}
      <form onSubmit={upload} className="card stack">
        <h3>Add a document</h3>
        <label>
          Title (optional)
          <input maxLength="180" name="title" />
        </label>
        <label>
          Source URL (optional)
          <input type="url" name="source_url" placeholder="https://…" />
        </label>
        <label
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            choose(e.dataTransfer.files[0]);
          }}
        >
          <UploadCloud /> {file?.name || "Drop a file or browse"}
          <input
            aria-label="Choose file"
            type="file"
            accept=".pdf,.docx,.txt,.md,.xlsx,.csv,.tsv,.json"
            onChange={(e) => {
              choose(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </label>
        <small>
          PDF, DOCX, TXT, MD, XLSX, CSV, TSV or JSON · up to 4 MB and 100,000
          characters. Use text-based files.
        </small>
        {file ? (
          <button type="button" onClick={() => setFile(null)}>
            Remove selected file
          </button>
        ) : (
          <label>
            Or paste text
            <textarea
              rows="4"
              value={text}
              maxLength="100000"
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        )}
        <button disabled={busy || (!file && !text.trim())} className="primary">
          {busy ? "Updating…" : "Add to library"}
        </button>
      </form>
      {notice && (
        <div className="row" role="status">
          {notice}
          {added && (
            <button className="primary" onClick={() => onAsk(added)}>
              Ask this document
            </button>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <h3>In this browser’s workspace</h3>
      <p>
        Uploads remain on the server until deleted. Clearing site data loses
        access to this workspace. Anyone using this browser profile can view it.
      </p>
      {data?.documents.map((d) => (
        <div className="card row" key={d.id}>
          <strong>
            {d.title} · {d.chunks} chunks
          </strong>
          <button className="secondary" onClick={() => onAsk(d)}>
            Search this file
          </button>
          <button
            className="icon"
            aria-label={"Delete " + d.title}
            disabled={busy}
            onClick={() => remove(d.id)}
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </section>
  );
}
