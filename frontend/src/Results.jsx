import React, { useEffect, useState } from "react";
import { BookOpen, Volume2, Square, ExternalLink } from "lucide-react";

const modes = {
  general: "General AI · no document evidence",
  extract: "Answer",
  composed: "Answer",
  summary: "AI summary · check the excerpts",
  no_evidence: "Insufficient evidence",
  blocked: "Request declined",
  clarify: "More detail needed",
};
export function Source({ hit }) {
  return (
    <div className="source">
      <div className="row">
        <strong>{hit.title}</strong>
        <span className="tag">
          Similarity {hit.score.toFixed(3)}
          {hit.keyword_rank ? " · Keyword #" + hit.keyword_rank : ""}
        </span>
      </div>
      <blockquote dir="auto">{hit.quote}</blockquote>
      <small className="source-link">
        {hit.source}
        {hit.url && /^https?:\/\//.test(hit.url) && (
          <a target="_blank" rel="noopener noreferrer" href={hit.url}>
            Open source <ExternalLink size={14} />
          </a>
        )}
      </small>
    </div>
  );
}
function Timings({ item }) {
  const { type, latency, whisperMs } = item;
  const sarvam = type === "sarvam";
  const stages = [
    ["Sarvam transcription", latency.stt_ms],
    ["Embedding", latency.embedding_ms],
    ["Hybrid search", latency.vector_search_ms],
    ["Generation", latency.llm_ms],
  ];
  return (
    <details>
      <summary>
        {type === "whisper" &&
          (whisperMs == null
            ? "Whisper · "
            : `Whisper ${whisperMs.toFixed(1)} ms · `)}
        {type === "browser" && "Browser dictation · "}
        {sarvam ? "Sarvam + query" : "Query"} {latency.total_ms.toFixed(1)} ms
      </summary>
      {type === "whisper" && (
        <p>
          {whisperMs == null
            ? "Whisper transcription time is not saved in history."
            : "Whisper and query times are measured separately on the server."}
        </p>
      )}
      {type === "browser" && <p>Query time excludes browser dictation.</p>}
      {item.model && <p>{item.model}</p>}
      {stages.map(([name, ms]) =>
        ms == null ? null : (
          <p key={name}>
            {name} · {ms.toFixed(2)} ms
          </p>
        ),
      )}
    </details>
  );
}

export function Result({ item, showQuery = false }) {
  const [speaking, setSpeaking] = useState(false);
  const [playbackError, setPlaybackError] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), [item]);
  function listen() {
    if (speaking) {
      speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    speechSynthesis.cancel();
    setPlaybackError(false);
    const utterance = new SpeechSynthesisUtterance(item.answer);
    const match = /[\u0900-\u097F]/.test(item.answer) ? "hi-IN" : undefined;
    utterance.lang =
      item.sources?.[0]?.language === "und"
        ? match || "en"
        : match || item.sources?.[0]?.language || "en";
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = (event) => {
      setSpeaking(false);
      if (!["canceled", "interrupted"].includes(event.error))
        setPlaybackError(true);
    };
    speechSynthesis.speak(utterance);
    setSpeaking(true);
  }
  return (
    <article className="card stack">
      <div className="row">
        <h3>{modes[item.mode]}</h3>
        {window.speechSynthesis && (
          <button className="secondary" onClick={listen}>
            {speaking ? <Square /> : <Volume2 />}
            {speaking ? "Stop" : "Listen"}
          </button>
        )}
      </div>
      {playbackError && (
        <p role="alert">
          Your browser couldn’t read this aloud. Check that a voice for this
          language is installed on your device.
        </p>
      )}
      {showQuery && <small dir="auto">{item.query}</small>}
      {item.sources.length > 0 && (
        <div className="attribution">
          <BookOpen />
          <span>
            {item.sources[0].title} · {item.sources[0].source}
          </span>
        </div>
      )}
      {item.notice && <p>{item.notice}</p>}
      <div dir="auto" className="answer">
        {item.answer}
      </div>
      {!!item.sources.length && (
        <details open={item.mode === "summary"}>
          <summary>Sources ({item.sources.length})</summary>
          {item.sources.map((s, i) => (
            <Source key={i} hit={s} />
          ))}
          <Timings item={item} />
        </details>
      )}
    </article>
  );
}
