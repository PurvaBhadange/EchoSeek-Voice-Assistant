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
let sampleLibrary;
export async function api(path, { method = "GET", body, signal } = {}) {
  if (sampleLibrary && path !== "health")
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
    if (path === "health") {
      if (data.status === "healthy" && data.requires_key === undefined) {
        ({ sampleLibrary } = await import("./sampleLibrary"));
        return sampleLibrary(path, {});
      }
      sampleLibrary = null;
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
