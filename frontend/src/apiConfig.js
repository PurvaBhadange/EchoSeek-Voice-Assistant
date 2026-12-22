import { sampleLibrary } from "./sampleLibrary";
const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
function workspaceToken() {
  let token = localStorage.getItem("echoseek.workspace");
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.setItem("echoseek.workspace", token);
  }
  return token;
}
// Start with local examples. Only a workspace-aware health response
// can enable private requests. Never retry queries, uploads or deletions.
let samplesOnly = true;
export function connectSearch(onReady, onStatus) {
  const controller = new AbortController();
  const { signal } = controller;
  let retry;
  let shown = false;
  function showSamples(message) {
    if (!shown) {
      shown = true;
      samplesOnly = true;
      onReady(sampleLibrary("health", {}));
    }
    onStatus(message);
  }
  const slow = setTimeout(
    () => showSamples("Connecting to your library…"),
    1800,
  );
  async function check(attempt) {
    try {
      const h = await api("health", { signal });
      if (signal.aborted) return;
      clearTimeout(slow);
      if (
        h.status !== "ready" ||
        typeof h.requires_key !== "boolean" ||
        !Number.isFinite(h.score_threshold) ||
        !Number.isFinite(h.top_k)
      ) {
        showSamples("");
        return;
      }
      samplesOnly = false;
      onReady(h);
    } catch (error) {
      if (signal.aborted) return;
      clearTimeout(slow);
      const delay = Math.max(
        [5000, 15000, 30000][attempt] || 0,
        error.retryAfter || 0,
      );
      if (attempt >= 3 || delay > 2147483647) {
        showSamples("");
        return;
      }
      showSamples("Retrying your library connection…");
      retry = setTimeout(() => check(attempt + 1), delay);
    }
  }
  check(0);
  return () => {
    clearTimeout(slow);
    clearTimeout(retry);
    controller.abort();
  };
}
export async function api(path, { method = "GET", body, signal } = {}) {
  if (samplesOnly && path !== "health")
    return sampleLibrary(path, { method, body });
  const headers = {};
  if (path !== "health") {
    headers["X-Workspace-Token"] = workspaceToken();
    const key = sessionStorage.getItem("echoseek.access");
    if (key) headers.Authorization = "Bearer " + key;
  }
  if (body && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 65000);
  const cancel = () => timeout.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const res = await fetch(
      base + "/api/" + (path === "health" ? path : "v1/" + path),
      { method, headers, body, signal: timeout.signal },
    );
    if (res.status === 429) {
      const header = res.headers.get("Retry-After");
      const wait =
        header && /^\d+$/.test(header)
          ? Number(header) * 1000
          : Date.parse(header) - Date.now();
      const error = new Error(
        "Too many requests. Please wait before trying again.",
      );
      error.retryAfter = wait > 0 ? wait : 0;
      throw error;
    }
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      if (res.status === 401)
        window.dispatchEvent(new Event("echoseek:locked"));
      throw new Error(
        typeof data?.detail === "string"
          ? data.detail
          : data?.detail?.[0]?.msg ||
              (data?.status === "empty"
                ? "The server corpus is empty."
                : "Server unavailable (" + res.status + "). Try again."),
      );
    }
    return data;
  } catch (err) {
    if (timeout.signal.aborted)
      throw new Error("Request cancelled or timed out.");
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
