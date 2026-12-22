import React, { useEffect, useState } from "react";
import {
  UploadCloud,
  RefreshCw,
  Trash2,
  FileText,
  ArrowUpRight,
  Plus,
} from "lucide-react";
import { api } from "./apiConfig";
export default function DatasetIngestion({
  onAsk,
  onChange,
  webHosts,
  paused,
  status,
  reconnect,
}) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(null);
  const [file, setFile] = useState(null);
  const [fetchPage, setFetchPage] = useState(false);
  const [text, setText] = useState("");
  async function load(signal) {
    try {
      setData(await api("datasets", { signal }));
    } catch (e) {
      if (!signal?.aborted) setError(e.message);
    }
  }
  useEffect(() => {
    if (paused) return;
    // Defer below-the-fold requests until the surface mounts, and cancel
    // any discarded render before it spends the workspace request budget.
    const controller = new AbortController();
    const frame = requestAnimationFrame(() => load(controller.signal));
    return () => {
      cancelAnimationFrame(frame);
      controller.abort();
    };
  }, [paused]);
  function choose(f) {
    if (!f) return;
    if (f.size > 4 * 1024 ** 2) {
      setError("Choose a file up to 4 MB.");
      return;
    }
    setFetchPage(false);
    setFile(f);
    setText("");
    setError("");
  }
  async function upload(e) {
    e.preventDefault();
    if (paused) return;
    const form = e.currentTarget;
    const body = new FormData(form);
    if (file) body.set("file", file);
    else if (fetchPage) body.set("fetch_page", "true");
    else body.set("text", text);
    if (!body.get("source_url")) body.delete("source_url");
    setBusy(true);
    setError("");
    setAdded(null);
    try {
      const item = await api("ingest", { method: "POST", body });
      setAdded(item);
      onChange();
      setFile(null);
      setText("");
      setFetchPage(false);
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
    setAdded(null);
    try {
      await api("datasets/" + id, { method: "DELETE" });
      onChange(id);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shelf stack">
      <h2 id="library-title">
        Your <em>library.</em>
      </h2>
      <div className="collection card">
        <form onSubmit={upload} className="stack">
          {paused ? (
            <div
              className="drop paused"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => e.preventDefault()}
            >
              <UploadCloud /> Uploads paused
            </div>
          ) : (
            <label
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                choose(e.dataTransfer.files[0]);
              }}
            >
              <UploadCloud />{" "}
              <span>{file?.name || "Drop a file or browse"}</span>
              <input
                aria-label="Choose file"
                type="file"
                accept=".pdf,.docx,.txt,.md,.xlsx,.csv,.tsv,.json,.srt,.vtt,.wav,.jpg,.jpeg,.png"
                onChange={(e) => {
                  choose(e.target.files[0]);
                  e.target.value = "";
                }}
              />
            </label>
          )}
          <details>
            <summary>Supported files · 4 MB</summary>
            <small>
              PDF, DOCX, TXT, MD, XLSX, CSV, TSV, JSON, PNG, JPG, SRT, VTT or
              WAV. Up to 100,000 characters or 3 scanned pages.
            </small>
          </details>
          {file?.name.toLowerCase().endsWith(".wav") && (
            <label>
              WAV · mono, 16 kHz, 16-bit PCM, up to 30 seconds
              <select name="language" aria-label="Audio language">
                {["en", "hi", "ta", "te", "mr", "bn"].map((tag) => (
                  <option key={tag} value={tag + "-IN"}>
                    {new Intl.DisplayNames(["en"], { type: "language" }).of(
                      tag,
                    )}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!file && webHosts.length > 0 && (
            <label>
              <input
                type="checkbox"
                checked={fetchPage}
                onChange={(e) => setFetchPage(e.target.checked)}
              />{" "}
              Import a web page from {webHosts.join(", ")}
            </label>
          )}
          {file ? (
            <button type="button" onClick={() => setFile(null)}>
              Remove selected file
            </button>
          ) : fetchPage ? null : (
            <label>
              <textarea
                aria-label="Or paste text"
                rows="2"
                placeholder="Paste a passage or note…"
                value={text}
                maxLength="100000"
                onChange={(e) => setText(e.target.value)}
              />
            </label>
          )}
          <details open={fetchPage || undefined}>
            <summary>{fetchPage ? "Web page" : "Title & source"}</summary>
            <div className="row">
              <label>
                Title (optional)
                <input
                  maxLength="180"
                  name="title"
                  placeholder="Document title"
                />
              </label>
              <label>
                {fetchPage ? "Page URL" : "Source URL (optional)"}
                <input
                  type="url"
                  required={fetchPage}
                  name="source_url"
                  placeholder="https://…"
                />
              </label>
            </div>
          </details>
          <button
            disabled={paused || busy || (!file && !fetchPage && !text.trim())}
            className="primary"
          >
            <Plus />
            {busy ? "Updating…" : "Add to library"}
          </button>
        </form>
        <div className="stack documents" aria-live="polite">
          <h3>Documents {data && <span>({data.documents.length})</span>}</h3>
          {paused && (
            <div className="empty">
              <span className="medallion">
                <FileText />
              </span>
              {status ? (
                <p>{status}</p>
              ) : (
                <button type="button" className="secondary" onClick={reconnect}>
                  <RefreshCw /> Reconnect
                </button>
              )}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {data?.documents.length === 0 && (
            <div className="empty">
              <span className="medallion">
                <FileText />
              </span>
              <strong>No uploads yet</strong>
            </div>
          )}
          {data?.documents.map((d) => (
            <div className="row document" key={d.id}>
              <FileText />
              <span>
                <strong>{d.title}</strong>
                <small>
                  {added?.id === d.id
                    ? "Indexed"
                    : d.chunks + (d.chunks === 1 ? " passage" : " passages")}
                </small>
              </span>
              <button
                className="secondary"
                aria-label={"Ask this document · " + d.title}
                onClick={() => onAsk(d)}
              >
                Ask <ArrowUpRight />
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
          {!paused && (
            <small>
              Stored on the server until deleted. This browser shares access.
              Clearing site data removes access.
            </small>
          )}
        </div>
      </div>
    </div>
  );
}
