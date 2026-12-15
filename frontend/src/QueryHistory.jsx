import React, { useState, useEffect } from "react";
import { api } from "./apiConfig";
import { Result } from "./Results";

export default function QueryHistory() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api("history")
      .then((d) => setItems(d.history))
      .catch((e) => setError(e.message));
  }, []);
  async function clear() {
    if (!confirm("Clear the question history for this browser workspace?"))
      return;
    try {
      await api("history", { method: "DELETE" });
      setItems([]);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <section className="stack">
      <div className="row">
        <h2>History</h2>
        {!!items?.length && (
          <button className="secondary" onClick={clear}>
            Clear history
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!items && !error && <p>Loading…</p>}
      {items?.length === 0 && <p>No saved questions yet.</p>}
      {items?.map((item) => (
        <div key={item.id}>
          <p>{new Date(item.timestamp).toLocaleString()}</p>
          <Result item={item} />
        </div>
      ))}
    </section>
  );
}
