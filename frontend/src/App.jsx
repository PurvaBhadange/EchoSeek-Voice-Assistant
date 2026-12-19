import React, { useState, useEffect, useRef } from "react";
import {
  Mic,
  Compass,
  Globe2,
  ChevronDown,
  Settings,
  Orbit as OrbitIcon,
  MapPin,
  Sparkles,
  ArrowUp,
  History,
  Library,
  X,
  ArrowUpRight,
  RefreshCw,
  AudioLines,
  BrainCircuit,
} from "lucide-react";
import { api } from "./apiConfig";
import { BrowserSpeech, canRecord, useVoice } from "./voice";
import DatasetIngestion from "./DatasetIngestion";
import QueryHistory from "./QueryHistory";
import VectorExplorer from "./VectorExplorer";
import Orb from "./Orb";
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
const icons = [MapPin, BrainCircuit, OrbitIcon];

export default function App() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Ask");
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
                onClick={() => setTab(title)}
              >
                <Icon />
                {title}
              </button>
            ))}
          </nav>
          <div className="actions">
            <span className={health ? "status" : "status offline"}>
              {health ? "Ready" : error ? "Offline" : "Connecting"}
            </span>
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
            {tab === "Ask" && <Console health={health} opts={opts} />}
            {tab === "Explore" && <VectorExplorer options={opts} />}
            {tab === "History" && <QueryHistory />}
            {tab === "Library" && <DatasetIngestion />}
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

function Console({ health, opts }) {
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
        for (const [k, v] of Object.entries(opts)) body.set(k, String(v));
      } else {
        body = {
          ...opts,
          query: text.trim(),
          input_mode: speech?.mode ?? "text",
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
  return (
    <section className="console">
      <div className="intro">
        <h1>
          Ask your <em>library.</em>
        </h1>
        <p>
          {health.demo ? "English & Hindi" : "Your collection"} <span>·</span>{" "}
          {health.passages} shared passages <span>·</span>{" "}
          {opts.use_gemini ? "Gemini summaries" : "Direct excerpts"}
        </p>
      </div>
      <div className="studio">
        <div className={"sound " + (listening ? "active" : "")}>
          <Wave />
          <Orb
            active={listening}
            disabled={busy || !provider || (recording && !listening)}
            onClick={
              listening
                ? voice.stop
                : () => {
                    setResult(null);
                    voice.start();
                  }
            }
          />
          <Wave />
        </div>
        <div aria-live="polite" className="caption">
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
                  ? "Speech unavailable in this browser"
                  : provider === "whisper"
                    ? dictation
                      ? "Review the transcript, then send your question"
                      : "Tap the mic to speak"
                    : provider === "sarvam"
                      ? "Stop to send audio to Sarvam AI · 30s max"
                      : "Tap to dictate, then review your question"}
        </div>
        {recording && (
          <button className="center" onClick={voice.cancel}>
            {voice.state === "transcribing"
              ? "Cancel transcription"
              : "Cancel recording"}
          </button>
        )}
        <form
          className="question"
          onSubmit={(e) => {
            e.preventDefault();
            ask(query, null, dictation);
          }}
        >
          <Sparkles aria-hidden="true" />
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
            placeholder="Type your question…"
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
      {busy && <p role="status">Searching your library…</p>}
      {error && <p role="alert">{error}</p>}
      {result && (
        <div ref={resultRef} aria-live="polite">
          <Result item={result} />
        </div>
      )}
      {!result && !busy && examples.length > 0 && (
        <div className="examples">
          <div className="divider">Try asking</div>
          <div className="suggestions">
            {examples.map((q, i) => {
              const Icon = icons[i] || Sparkles;
              return (
                <button key={i} disabled={recording} onClick={() => ask(q)}>
                  <Icon />
                  {q}
                  <ArrowUpRight />
                </button>
              );
            })}
          </div>
        </div>
      )}
      <p className="fine">
        {provider === "whisper"
          ? "Up to 30 seconds of audio goes to EchoSeek for transcription when recording ends. Audio is not saved."
          : provider === "browser"
            ? "Browser dictation may send audio to your browser’s speech service."
            : provider === "sarvam"
              ? "Stopping sends the recording to Sarvam for transcription."
              : ""}{" "}
        The last 50 questions and results stay in this workspace until cleared
        in History.
      </p>
    </section>
  );
}
function Wave() {
  return (
    <div className="wave" aria-hidden="true">
      {Array.from({ length: 58 }, (_, i) => {
        const profile =
          Math.sin(i * 0.063) ** 2 * 0.44 + Math.sin(i * 0.158) ** 4 * 0.6;
        return (
          <i
            key={i}
            style={{
              height:
                2 +
                (0.08 + Math.abs(Math.sin(i * 7.31)) ** 2) *
                  profile *
                  (10 + i * 1.55) +
                "%",
              animationDelay: -i * 0.075 + "s",
            }}
          />
        );
      })}
    </div>
  );
}
