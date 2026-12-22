import React, { useState, useEffect, useRef } from "react";
import {
  Mic,
  Globe2,
  ChevronDown,
  Settings,
  Plus,
  Square,
  FileText,
  ArrowUpRight,
  MessageSquare,
  ShieldCheck,
  ArrowUp,
  X,
  RefreshCw,
  AudioLines,
} from "lucide-react";
import { api } from "./apiConfig";
import { BrowserSpeech, canRecord, useVoice } from "./voice";
import DatasetIngestion from "./DatasetIngestion";
import QueryHistory from "./QueryHistory";
import VectorExplorer from "./VectorExplorer";
import Pond from "./Pond";
import { navigate, useDive } from "./dive";
import { Result } from "./Results";

const tabs = ["Ask", "Explore", "History", "Library"];

function DepthGauge({ current }) {
  return (
    <div className="depth-gauge" role="group" aria-label="Pond depth">
      {tabs.map((title) => (
        <button
          key={title}
          aria-label={`Dive to ${title}`}
          aria-current={current === title ? "location" : undefined}
          onClick={() => navigate(title)}
        >
          <span>{title}</span>
        </button>
      ))}
      <i aria-hidden="true" />
    </div>
  );
}

const langs = {
  "en-IN": "English (India)",
  "hi-IN": "हिन्दी",
  "mr-IN": "मराठी",
  "ta-IN": "தமிழ்",
  "te-IN": "తెలుగు",
  "bn-IN": "বাংলা",
};
const samples = [
  "Where is Goa located?",
  "What is RAG?",
  "चंद्रयान-3 कब उतरा था?",
];

export default function App() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState("");

  const [selectedFile, setSelectedFile] = useState(null);
  const [revision, setRevision] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [locked, setLocked] = useState(false);
  const [key, setKey] = useState("");
  const [opts, setOpts] = useState(null);
  const tab = useDive(Boolean(health && opts && !locked));
  const dialog = useRef();
  function connect() {
    setHealth(null);
    setError("");
    api("health")
      .then((h) => {
        setHealth(h);
        setLocked(h.requires_key && !sessionStorage.getItem("echoseek.access"));
        setOpts({
          top_k: h.top_k,
          score_threshold: h.score_threshold,
          use_gemini: false,
          answer_mode: "documents",
        });
      })
      .catch((e) => setError(e.message));
  }
  useEffect(() => {
    connect();
    const lock = () => {
      sessionStorage.removeItem("echoseek.access");
      setLocked(true);
      setError("Check your server access key.");
    };
    window.addEventListener("echoseek:locked", lock);
    return () => window.removeEventListener("echoseek:locked", lock);
  }, []);
  async function unlock(e) {
    e.preventDefault();
    setSelectedFile(null);
    setOpts((o) => ({ ...o, answer_mode: "documents", use_gemini: false }));
    sessionStorage.setItem("echoseek.access", key);
    try {
      await api("datasets");
      setLocked(false);
      setError("");
      setKey("");
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <>
      <header>
        <div className="wrap top">
          <div className="logo">
            <img src="/mark.svg" width="42" height="42" alt="" />
            EchoSeek
          </div>
          <nav aria-label="Sections">
            {tabs.map((title) => (
              <button
                key={title}
                disabled={!health || locked}
                aria-current={tab === title ? "location" : undefined}
                onClick={() => navigate(title)}
              >
                {title}
                <svg className="wake" viewBox="0 0 40 8" aria-hidden="true">
                  <path d="M1 4 Q6 0 11 4 T21 4 T31 4 Q35 7 39 4" />
                </svg>
              </button>
            ))}
          </nav>
          <div className="actions">
            <button
              className="add"
              aria-label="Add document"
              disabled={!health || locked}
              onClick={() => navigate("Library")}
            >
              <Plus /> <span>Add document</span>
            </button>
            <button
              aria-label="Settings"
              className="icon"
              disabled={!opts || locked}
              onClick={() => dialog.current.showModal()}
            >
              <Settings />
            </button>
          </div>
        </div>
        {health && opts && !locked && <DepthGauge current={tab} />}
      </header>
      <main className="wrap">
        {error && (
          <p role="alert">
            {error}{" "}
            {!health && (
              <button onClick={connect}>
                <RefreshCw />
                Retry
              </button>
            )}
          </p>
        )}
        {!health && !error && <p role="status">Loading the search index…</p>}
        {health && locked && (
          <form onSubmit={unlock} className="card stack">
            <h2>Unlock EchoSeek</h2>
            <label>
              {health.personal_keys
                ? "Personal access key"
                : "Server access key"}
              <input
                type="password"
                required
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            </label>
            <button className="primary">Unlock</button>
          </form>
        )}
        {health && opts && !locked && (
          <>
            <Console
              health={health}
              opts={opts}
              active={tab === "Ask"}
              onAnswer={() => setHistoryVersion((v) => v + 1)}
              file={selectedFile}
              clearFile={() => setSelectedFile(null)}
            />
            <canvas className="underwater" aria-hidden="true" />
            <section
              className="level deep"
              id="Explore"
              tabIndex={-1}
              aria-labelledby="explore-title"
            >
              <VectorExplorer options={opts} revision={revision} />
              <DiveLink to="History">View past questions</DiveLink>
            </section>
            <section
              className="level deep"
              id="History"
              tabIndex={-1}
              aria-labelledby="history-title"
            >
              <QueryHistory version={historyVersion} />
              <DiveLink to="Library">Manage documents</DiveLink>
            </section>
            <section
              className="level deep"
              id="Library"
              tabIndex={-1}
              aria-labelledby="library-title"
            >
              {health.sampleOnly ? (
                <div className="card stack">
                  <h2 id="library-title">Library update in progress</h2>
                  <p>
                    Uploads are paused until the private document service is
                    ready.
                  </p>
                  <button className="secondary" onClick={connect}>
                    Reconnect
                  </button>
                </div>
              ) : (
                <DatasetIngestion
                  webHosts={health.web_hosts || []}
                  onAsk={(doc) => {
                    setOpts((o) => ({ ...o, answer_mode: "documents" }));
                    setSelectedFile(doc);
                    navigate("Ask");
                  }}
                  onChange={(removed) => {
                    if (removed && removed === selectedFile?.id)
                      setSelectedFile(null);
                    setRevision((v) => v + 1);
                  }}
                />
              )}
              <DiveLink to="Ask">Back to the surface</DiveLink>
            </section>
            <dialog ref={dialog} aria-labelledby="settings-title">
              <div className="stack">
                <div className="row">
                  <h2 id="settings-title">Settings</h2>
                  <button
                    className="icon"
                    aria-label="Close"
                    onClick={() => dialog.current.close()}
                  >
                    <X />
                  </button>
                </div>
                <label>
                  Answer mode
                  <select
                    value={opts.answer_mode}
                    onChange={(e) => {
                      const mode = e.target.value;
                      if (mode === "general") setSelectedFile(null);
                      setOpts({
                        ...opts,
                        answer_mode: mode,
                        use_gemini: false,
                      });
                    }}
                  >
                    <option value="documents">Documents only</option>
                    <option value="general" disabled={!health.general_model}>
                      General AI
                      {!health.general_model && " (server model required)"}
                    </option>
                  </select>
                </label>
                {opts.answer_mode === "general" ? (
                  <p>
                    Only your question goes to {health.general_model}. Your
                    files and history stay out of the prompt.
                  </p>
                ) : (
                  <>
                    <label>
                      <span className="row">
                        Passage limit <strong>{opts.top_k}</strong>
                      </span>
                      <input
                        type="range"
                        min="1"
                        max="10"
                        value={opts.top_k}
                        onChange={(e) =>
                          setOpts({ ...opts, top_k: +e.target.value })
                        }
                      />
                    </label>
                    <label>
                      <span className="row">
                        Minimum similarity{" "}
                        <strong>{opts.score_threshold.toFixed(2)}</strong>
                      </span>
                      <input
                        type="range"
                        min={health.score_threshold}
                        max="1"
                        step="0.01"
                        value={opts.score_threshold}
                        onChange={(e) =>
                          setOpts({ ...opts, score_threshold: +e.target.value })
                        }
                      />
                    </label>
                    <small>
                      Higher similarity filters out weaker matches and may
                      return fewer passages.
                    </small>
                    <details>
                      <summary>Search model</summary>
                      <small>
                        {health.embedding_model}
                        {health.revision && " · " + health.revision.slice(0, 8)}
                      </small>
                    </details>
                    {health.document_model && (
                      <p>
                        Document summaries use {health.document_model} on the
                        configured model server. Check the cited passages.
                      </p>
                    )}
                    {health.gemini_model && (
                      <>
                        <label>
                          <input
                            type="checkbox"
                            checked={opts.use_gemini}
                            onChange={(e) =>
                              setOpts({ ...opts, use_gemini: e.target.checked })
                            }
                          />{" "}
                          Use {health.gemini_model}
                        </label>
                        <p>
                          Enabling Gemini sends the question and matching
                          passages, including uploads, to Google. Direct
                          excerpts stay on this server.
                        </p>
                      </>
                    )}
                  </>
                )}
                <button
                  className="primary"
                  onClick={() => dialog.current.close()}
                >
                  Done
                </button>
                {health.requires_key && (
                  <button
                    onClick={() => {
                      sessionStorage.removeItem("echoseek.access");
                      setLocked(true);
                    }}
                  >
                    Lock workspace
                  </button>
                )}
              </div>
            </dialog>
          </>
        )}
      </main>
    </>
  );
}

function DiveLink({ to, children }) {
  const Icon = to === "Ask" ? ArrowUp : ChevronDown;
  return (
    <button className="dive-link" onClick={() => navigate(to)}>
      {children}
      <Icon />
    </button>
  );
}

function Console({ health, opts, file, clearFile, active, onAnswer }) {
  const whisper = Boolean(canRecord && health.whisper_model);
  const [provider, setProvider] = useState(
    whisper
      ? "whisper"
      : BrowserSpeech
        ? "browser"
        : health.sarvam_model && canRecord
          ? "sarvam"
          : "",
  );
  const [language, setLanguage] = useState("en-IN");
  const [query, setQuery] = useState("");
  const [dictation, setDictation] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [examples, setExamples] = useState(health.demo ? samples : []);
  const controller = useRef();
  const resultRef = useRef();
  const pond = useRef();
  const mic = useRef();
  useEffect(() => {
    if (!health.demo)
      api("datasets")
        .then((d) => setExamples(d.examples.slice(0, 4)))
        .catch((e) => setError(e.message));
    return () => {
      controller.current?.abort();
    };
  }, [health]);
  useEffect(() => {
    if (result && active)
      resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [result]);
  async function ask(text, audio, speech = null) {
    if (busy) return;
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setResult(null);
    setError("");
    if (!audio) {
      setQuery(text);
      setDictation(speech);
    }
    try {
      let body;
      if (audio) {
        body = new FormData();
        body.set("file", audio, "voice.wav");
        body.set("language", language);
        if (file) body.set("document_id", file.id);
        for (const [k, v] of Object.entries(opts)) body.set(k, String(v));
      } else {
        body = {
          ...opts,
          query: text.trim(),
          input_mode: speech?.mode ?? "text",
          document_id: file?.id,
        };
      }
      const data = await api(audio ? "voice-query" : "query", {
        method: "POST",
        body,
        signal: c.signal,
      });
      if (audio) setQuery(data.transcript);
      onAnswer();
      setResult({ ...data, whisperMs: speech?.whisperMs });
      setDictation(null);
    } catch (e) {
      if (!c.signal.aborted) setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const voice = useVoice({
    provider,
    language,
    onText: (t, mode, whisperMs) => {
      setQuery(t);
      setDictation({ mode, whisperMs });
    },
    onNetworkError: (message) => {
      if (whisper) {
        setProvider("whisper");
        setError(
          message +
            " EchoSeek dictation is selected. Tap the microphone to record again.",
        );
      } else {
        setError(
          message +
            (health.sarvam_model && canRecord
              ? " Choose Sarvam AI or type your question."
              : " Check your connection or type your question."),
        );
      }
    },
    onAudio: (a) => ask("", a),
    onSpeech: () => pond.current?.splash(mic.current),
    onError: setError,
  });
  useEffect(() => {
    if (!active) voice.cancel();
  }, [active]);
  useEffect(() => {
    controller.current?.abort();
    setResult(null);
    setError("");
  }, [file?.id, opts.answer_mode]);
  const listening = voice.state === "recording";
  const recording = voice.state !== "idle";
  const toggleRecording = listening
    ? voice.stop
    : () => {
        setResult(null);
        voice.start();
      };
  const micDisabled = !active || busy || !provider || (recording && !listening);
  const micLabel = listening ? "Stop recording" : "Start recording";
  return (
    <section
      className="console level"
      id="Ask"
      tabIndex={-1}
      aria-labelledby="ask-title"
    >
      <Pond ref={pond} active={active} />
      <div className="studio">
        <h1 id="ask-title">
          {opts.answer_mode === "general" ? (
            <>
              Ask <em>general AI.</em>
            </>
          ) : (
            <>
              Dive into your <em>{file ? "file." : "documents."}</em>
            </>
          )}
        </h1>
        {opts.answer_mode === "general" && (
          <p className="intro">No documents or citations</p>
        )}
        {opts.answer_mode === "documents" && !file && !health.sampleOnly && (
          <p className="intro guidance">
            Upload a document. Ask by voice or text. Get answers with sources.
          </p>
        )}
        {health.sampleOnly && (
          <p className="intro">
            Sample library only · Document service updating
          </p>
        )}
        <div className="voice-zone">
          <button
            ref={mic}
            id="record"
            type="button"
            className={listening ? "record live" : "record"}
            aria-label={micLabel}
            title={micLabel}
            disabled={micDisabled}
            onClick={toggleRecording}
          >
            {listening ? <Square fill="currentColor" /> : <Mic />}
          </button>
        </div>
        <div className="caption" aria-live="polite">
          {listening
            ? "Listening · " +
              voice.seconds +
              "s / 30s" +
              (provider === "whisper"
                ? " · Stop to send audio to EchoSeek"
                : "")
            : voice.state === "transcribing"
              ? "Transcribing on EchoSeek…"
              : recording
                ? "Preparing audio…"
                : !provider
                  ? "Microphone unavailable. You can still type."
                  : dictation
                    ? "Review the transcript, then send your question."
                    : provider === "sarvam"
                      ? "Stop to send audio to Sarvam AI · 30s max"
                      : "Tap to speak"}
        </div>
        {recording && (
          <button className="secondary" onClick={voice.cancel}>
            {voice.state === "transcribing"
              ? "Cancel transcription"
              : "Cancel recording"}
          </button>
        )}
        {file && (
          <div className="scope">
            <FileText />
            <strong>{file.title}</strong>
            <button
              disabled={recording || busy}
              onClick={() => {
                setResult(null);
                setError("");
                clearFile();
              }}
              aria-label="Search the whole library"
              title="Search the whole library"
            >
              <X />
            </button>
          </div>
        )}
        <form
          className="question"
          onSubmit={(e) => {
            e.preventDefault();
            ask(query, null, dictation);
          }}
        >
          <MessageSquare aria-hidden="true" />
          <input
            aria-label="Question"
            disabled={busy || recording}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setError("");
              if (!e.target.value.trim()) setDictation(null);
              setResult(null);
            }}
            maxLength={1000}
            placeholder={
              listening
                ? "Listening…"
                : provider
                  ? "Or type your question…"
                  : "Type your question…"
            }
          />
          {busy ? (
            <button
              type="button"
              onClick={() => controller.current?.abort()}
              aria-label="Cancel request"
            >
              <X />
            </button>
          ) : (
            <button
              aria-label="Ask"
              className="primary"
              disabled={recording || query.trim().length < 2}
            >
              <ArrowUp />
            </button>
          )}
        </form>
        <div className="preferences">
          <label>
            <AudioLines />
            <select
              aria-label="Speech provider"
              disabled={recording || busy || !provider}
              value={provider}
              onChange={(e) => {
                setError("");
                setProvider(e.target.value);
              }}
            >
              {!provider && <option value="">Keyboard only</option>}
              {whisper && <option value="whisper">EchoSeek dictation</option>}
              {BrowserSpeech && (
                <option value="browser">Browser dictation</option>
              )}
              {health.sarvam_model && canRecord && (
                <option value="sarvam">Sarvam AI</option>
              )}
            </select>
            <ChevronDown />
          </label>{" "}
          <label>
            <Globe2 />
            <select
              aria-label="Language"
              disabled={recording || busy || !provider}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              {Object.entries(langs).map(([v, l]) => (
                <option value={v} key={v}>
                  {l}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
        </div>
      </div>
      {busy && (
        <p role="status">
          {opts.answer_mode === "general"
            ? "Asking the model…"
            : file
              ? "Searching this document…"
              : "Searching your library…"}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <div ref={resultRef} aria-live="polite">
          <Result item={result} showQuery={result.query !== query} />
        </div>
      )}
      {!result &&
        !busy &&
        !file &&
        opts.answer_mode === "documents" &&
        examples.length > 0 && (
          <section className="examples">
            <h2>{health.demo ? "Sample questions" : "Try asking"}</h2>
            <div className="suggestions">
              {examples.map((q, i) => (
                <button
                  key={q}
                  aria-label={q}
                  disabled={recording}
                  onClick={() => ask(q)}
                >
                  <span lang={health.demo && i === 2 ? "hi" : undefined}>
                    {q}
                  </span>
                  <ArrowUpRight />
                </button>
              ))}
            </div>
          </section>
        )}
      <p className="fine">
        <ShieldCheck aria-hidden="true" />
        <span>
          {provider === "whisper"
            ? "EchoSeek transcribes up to 30 seconds. Audio isn’t stored."
            : provider === "browser"
              ? "Browser dictation may send audio to your browser’s speech service."
              : provider === "sarvam"
                ? "Stopping sends the recording to Sarvam for transcription."
                : ""}{" "}
        </span>
      </p>
      <DiveLink to="Explore">Dive into Explore</DiveLink>
    </section>
  );
}
