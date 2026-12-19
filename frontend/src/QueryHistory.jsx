import React, { useState, useEffect } from "react";
import { ChevronDown, History, MessageSquare, Mic, Trash2 } from "lucide-react";
import { api } from "./apiConfig";
import { Result } from "./Results";
import { navigate } from "./dive";

export default function QueryHistory({ version }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(3);
  const [expanded, setExpanded] = useState(null);
  useEffect(() => {
    // Load before scrolling so the timeline cannot move the Library target.
    const controller = new AbortController();
    const frame = requestAnimationFrame(() =>
      api("history", { signal: controller.signal })
        .then((d) => {
          setItems(d.history);
          setError("");
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        }),
    );
    return () => {
      cancelAnimationFrame(frame);
      controller.abort();
    };
  }, [version]);
  async function clear() {
    if (!confirm("Clear the question history for this browser workspace?"))
      return;
    try {
      await api("history", { method: "DELETE" });
      setItems([]);
      setLimit(3);
      setExpanded(null);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <div className="journey stack">
      <div className="zone">
        <History /> Among the roots
      </div>
      <h2 id="history-title">
        Question <em>history.</em>
      </h2>
      <p>Revisit an answer, listen again or check the original source.</p>
      {error && <p role="alert">{error}</p>}
      {!items && !error && <p>Loading…</p>}
      {items?.length === 0 && (
        <div className="card row">
          <span>No saved questions yet.</span>
          <button className="secondary" onClick={() => navigate("Ask")}>
            <Mic />
            Ask a question
          </button>
        </div>
      )}
      <div className="timeline stack">
        {items?.slice(0, limit).map((item) => {
          const Icon = item.type === "text" ? MessageSquare : Mic;
          const open = expanded === item.id;
          const stamp = new Date(item.timestamp);
          return (
            <div key={item.id} className="entry card">
              <button
                className="revisit"
                aria-expanded={open}
                onClick={() => setExpanded(open ? null : item.id)}
              >
                <span className="medallion">
                  <Icon />
                </span>
                <span>
                  <strong dir="auto">{item.query}</strong>
                  <time dateTime={stamp.toISOString()}>
                    {stamp.toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </time>
                </span>
                <ChevronDown />
              </button>
              {open && <Result item={item} />}
            </div>
          );
        })}
      </div>
      {!!items?.length && (
        <div className="row">
          {items.length > limit && (
            <button className="secondary" onClick={() => setLimit(limit + 5)}>
              Show more <ChevronDown />
            </button>
          )}
          <button className="clear" onClick={clear}>
            <Trash2 /> Clear history
          </button>
        </div>
      )}
    </div>
  );
}
