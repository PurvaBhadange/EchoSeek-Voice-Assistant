import React, { useState, useEffect, useRef } from "react";
import {
  Mic,
  Compass,
  Globe2,
  ChevronDown,
  Settings,
  Plus,
  Square,
  FileText,
  BookOpen,
  ShieldCheck,
  ArrowUp,
  History,
  Library,
  X,
  ArrowUpRight,
  RefreshCw,
  AudioLines,
} from "lucide-react";
import { api } from "./apiConfig";
import { BrowserSpeech, canRecord, useVoice } from "./voice";
import DatasetIngestion from "./DatasetIngestion";
import QueryHistory from "./QueryHistory";
import VectorExplorer from "./VectorExplorer";
import { Result } from "./Results";

const tabs = [
  ["Ask", Mic],
  ["Explore", Compass],
  ["History", History],
  ["Library", Library],
];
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
const topics = ["Geography", "Artificial intelligence", "Space science"];

export default function App() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Ask");
  const [selectedFile, setSelectedFile] = useState(null);
  function navigate(next, file = null) {
    setSelectedFile(file);
    setTab(next);
    window.scrollTo(0, 0);
  }
  const [locked, setLocked] = useState(false);
  const [key, setKey] = useState("");
  const [opts, setOpts] = useState(null);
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
          <nav>
            {tabs.map(([title, Icon]) => (
              <button
                key={title}
                aria-current={tab === title ? "page" : undefined}
                onClick={() => {
                  if (title !== tab) navigate(title);
                }}
              >
                <Icon />
                {title}
              </button>
            ))}
          </nav>
          <div className="actions">
            <button
              className="primary add"
              disabled={!health || locked}
              onClick={() => navigate("Library")}
            >
              <Plus /> Add document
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
              Server access key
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
            {tab === "Ask" && (
              <Console
                health={health}
                opts={opts}
                file={selectedFile}
                clearFile={() => setSelectedFile(null)}
              />
            )}
            {tab === "Explore" && <VectorExplorer options={opts} />}
            {tab === "History" && <QueryHistory />}
            {tab === "Library" && (
              <DatasetIngestion onAsk={(doc) => navigate("Ask", doc)} />
            )}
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
                <p>
                  {health.embedding_model} · {health.revision?.slice(0, 8)}
                </p>
                <label>
                  Passage limit · {opts.top_k}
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
                  Minimum similarity · {opts.score_threshold.toFixed(2)}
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
                <label>
                  <input
                    type="checkbox"
                    checked={opts.use_gemini}
                    disabled={!health.gemini_model}
                    onChange={(e) =>
                      setOpts({ ...opts, use_gemini: e.target.checked })
                    }
                  />{" "}
                  {health.gemini_model
                    ? "Use " + health.gemini_model
                    : "Gemini unavailable"}
                </label>
                <p>
                  Enabling Gemini sends the question and matching passages,
                  including uploads, to Google. Direct excerpts stay on this
                  server.
                </p>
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

function Console({ health, opts, file, clearFile }) {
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
    if (result) resultRef.current?.scrollIntoView({ block: "nearest" });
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
    onError: setError,
  });
  const listening = voice.state === "recording";
  const recording = voice.state !== "idle";
  const toggleRecording = listening
    ? voice.stop
    : () => {
        setResult(null);
        voice.start();
      };
  const micDisabled = busy || !provider || (recording && !listening);
  const micLabel = listening ? "Stop recording" : "Start recording";
  return (
    <section className="console">
      <div className="hero">
        <div className="studio">
          <div className="eyebrow">
            <AudioLines /> Voice-powered search
          </div>
          <h1>
            Ask your {file ? "file" : "documents"}.<br />
            <em>
              {window.speechSynthesis
                ? "Hear the answer."
                : "Find the passage."}
            </em>
          </h1>
          <p className="intro">
            {file
              ? "Speak or type a question to search only the selected document."
              : "Can’t remember which page? Ask by voice or text. EchoSeek searches your PDFs and notes and shows you the passage and its source."}
          </p>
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
            <button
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
                    ? "Tap the mic or type a question…"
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
                        : ""}
          </div>
          {recording && (
            <button className="secondary" onClick={voice.cancel}>
              {voice.state === "transcribing"
                ? "Cancel transcription"
                : "Cancel recording"}
            </button>
          )}
        </div>
        <label
          className={
            "illustration" +
            (listening ? " listening" : "") +
            (micDisabled ? " unavailable" : "")
          }
          htmlFor="record"
          aria-hidden="true"
          title={micDisabled ? undefined : micLabel}
        >
          <img
            src="/spoken-library.webp"
            width="1402"
            height="1122"
            alt=""
            fetchpriority="high"
          />
          {listening && (
            <span>
              <AudioLines />
              Recording
            </span>
          )}
        </label>
      </div>
      {busy && (
        <p role="status">
          {file ? "Searching this document…" : "Searching your library…"}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <div ref={resultRef} aria-live="polite">
          <Result item={result} />
        </div>
      )}
      {!result && !busy && !file && examples.length > 0 && (
        <section className="examples">
          <div className="row">
            <h2>{health.demo ? "Try the sample library" : "Try a question"}</h2>
            <small>
              <BookOpen />
              {health.passages} shared passages{" "}
              {health.demo && " · English & Hindi"}
            </small>
          </div>
          <div className="suggestions">
            {examples.map((q, i) => (
              <button
                key={q}
                aria-label={q}
                disabled={recording}
                onClick={() => ask(q)}
              >
                {health.demo && (
                  <span
                    aria-hidden="true"
                    className={"example-art example-" + i}
                  />
                )}
                <span>
                  {health.demo && <small>{topics[i]}</small>}
                  <span lang={health.demo && i === 2 ? "hi" : undefined}>
                    {q}
                  </span>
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
            ? "Up to 30 seconds of audio goes to EchoSeek for transcription when recording ends. Audio is not saved."
            : provider === "browser"
              ? "Browser dictation may send audio to your browser’s speech service."
              : provider === "sarvam"
                ? "Stopping sends the recording to Sarvam for transcription."
                : ""}{" "}
          Review or clear your last 50 questions in History.
        </span>
      </p>
    </section>
  );
}
