// Old deployments have a shared, unscoped history. Keep their traffic local
// until the workspace-aware API is serving the new release.
import library from "../../data/sample/demo.json";

let history = [];
const words = (text) => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];

export function sampleLibrary(path, { method, body }) {
  if (path === "health")
    return {
      sampleOnly: true,
      demo: true,
      passages: library.length,
      top_k: 3,
      score_threshold: 1,
      embedding_model: "Sample library · exact keywords",
    };
  if (path === "history") {
    if (method === "DELETE") history = [];
    return { history };
  }
  if (!["search", "query"].includes(path))
    throw Error("Document service is updating.");
  const start = performance.now();
  const tokens = words(body.query).filter(
    (w) => !["what", "where", "is", "the", "a", "an", "of"].includes(w),
  );
  const hits = library
    .flatMap((p) => {
      const keys = new Set(words([p.title, p.query, p.text].join(" ")));
      if (!tokens.length || !tokens.every((w) => keys.has(w))) return [];
      return [
        {
          ...p,
          chunk_id: p.id,
          quote: p.text,
          score: 1,
          exact: words(p.query || "").join(" ") === words(body.query).join(" "),
        },
      ];
    })
    .sort((a, b) => Number(b.exact) - Number(a.exact))
    .slice(0, body.top_k);
  if (path === "search")
    return { query: body.query, hits, total_hits: hits.length };
  const item = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    query: body.query,
    type: body.input_mode,
    sources: hits.slice(0, 1),
    mode: hits.length ? "extract" : "no_evidence",
    answer: hits[0]?.quote || "No match in the sample library.",
    latency: { total_ms: performance.now() - start },
  };
  history = [item, ...history].slice(0, 50);
  return item;
}
