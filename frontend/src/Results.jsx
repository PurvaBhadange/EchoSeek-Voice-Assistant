import React, { useEffect, useState } from "react";
import { Volume2, Square, ExternalLink } from "lucide-react";

const modes = {
  extract: "Matching passage",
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
        <span className="tag">Similarity {hit.score.toFixed(3)}</span>
      </div>
      <blockquote dir="auto">{hit.quote}</blockquote>
      <small>
        {hit.source} · {hit.chunk_id}{" "}
        {hit.url && /^https?:\/\//.test(hit.url) && (
          <a target="_blank" rel="noopener noreferrer" href={hit.url}>
            {" "}
            Open source <ExternalLink size={14} />
          </a>
        )}
      </small>
    </div>
  );
}
export function Result({ item }) {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), [item]);
  function listen() {
    if (speaking) {
      speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(item.answer);
    const match = /[\u0900-\u097F]/.test(item.answer) ? "hi-IN" : undefined;
    utterance.lang =
      item.sources?.[0]?.language === "und"
        ? match || "en"
        : match || item.sources?.[0]?.language || "en";
    utterance.onend = utterance.onerror = () => setSpeaking(false);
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
      <small dir="auto">{item.query}</small>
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
        </details>
      )}
      <details>
        <summary>
          {item.type} · {item.latency.total_ms.toFixed(1)} ms pipeline time
        </summary>
        {item.model && <p>{item.model}</p>}
        {Object.entries(item.latency).map(([key, value]) => (
          <p key={key}>
            {key.replace("_ms", "").replace("_", " ")} ·{" "}
            {value == null ? "Not run" : value.toFixed(2) + " ms"}
          </p>
        ))}
      </details>
    </article>
  );
}
