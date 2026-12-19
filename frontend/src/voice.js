import { useEffect, useRef, useState } from "react";
import { monitorSpeech } from "./speechMeter";
import { api } from "./apiConfig";
export const BrowserSpeech =
  window.SpeechRecognition || window.webkitSpeechRecognition;
export const canRecord = !!(
  navigator.mediaDevices?.getUserMedia &&
  window.MediaRecorder &&
  window.AudioContext &&
  window.OfflineAudioContext
);

// Resample browser-specific WebM/MP4 recordings before sending a PCM WAV.
async function wav(blob) {
  const ctx = new AudioContext();
  try {
    const input = await ctx.decodeAudioData(await blob.arrayBuffer());
    const length = Math.min(480000, Math.ceil(input.duration * 16000));
    const output = new OfflineAudioContext(1, length, 16000);
    const source = output.createBufferSource();
    source.buffer = input;
    source.connect(output.destination);
    source.start();
    const samples = (await output.startRendering()).getChannelData(0);
    const bytes = new ArrayBuffer(44 + 2 * samples.length);
    const view = new DataView(bytes);
    const text = (i, v) =>
      Array.from(v).forEach((s, j) => view.setUint8(i + j, s.charCodeAt(0)));
    text(0, "RIFF");
    view.setUint32(4, bytes.byteLength - 8, true);
    text(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 16000, true);
    view.setUint32(28, 32000, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, "data");
    view.setUint32(40, bytes.byteLength - 44, true);
    samples.forEach((v, i) =>
      view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true),
    );
    return new Blob([bytes], { type: "audio/wav" });
  } finally {
    await ctx.close();
  }
}

function speechError(code) {
  switch (code) {
    case "network":
      return "Your browser couldn’t reach its speech service.";
    case "not-allowed":
      return "Microphone access was denied. Allow microphone access for this site and try again.";
    case "service-not-allowed":
      return "Browser dictation is disabled. Choose another input method.";
    case "no-speech":
      return "No speech detected. Try speaking closer to the microphone.";
    case "language-not-supported":
      return "Browser dictation doesn’t support this language. Choose a different language or provider.";
    case "audio-capture":
      return "No microphone is available. Check your input device.";
    default:
      return "Dictation stopped. Try again or type your question.";
  }
}

export function useVoice({
  provider,
  language,
  onText,
  onAudio,
  onError,
  onNetworkError,
  onSpeech,
}) {
  const active = useRef(null);
  const [state, setState] = useState("idle");
  const [seconds, setSeconds] = useState(0);
  function release(s) {
    clearInterval(s.timer);
    clearTimeout(s.timeout);
    s.stopMeter?.();
    s.stopMeter = null;
    s.stream?.getTracks().forEach((t) => t.stop());
  }
  function cancel() {
    const s = active.current;
    active.current = null;
    if (!s) return;
    release(s);
    s.request?.abort();
    s.recognition?.abort();
    if (s.recorder?.state === "recording") s.recorder.stop();
    setState("idle");
  }
  useEffect(() => cancel, []);
  function stop() {
    const s = active.current;
    if (!s) return;
    clearInterval(s.timer);
    s.stopMeter?.();
    s.stopMeter = null;
    setState("finishing");
    s.timeout = setTimeout(() => {
      if (active.current === s) {
        cancel();
        onError("Recording timed out. Try again.");
      }
    }, 8000);
    if (s.recognition) s.recognition.stop();
    else if (s.recorder?.state === "recording") s.recorder.stop();
  }
  async function start() {
    if (active.current) return;
    onError("");
    const s = { text: "" };
    active.current = s;
    const fail = (msg) => {
      if (active.current === s) {
        cancel();
        onError(msg);
      }
    };
    const finish = () => {
      release(s);
      active.current = null;
      setState("idle");
    };
    setState("starting");
    setSeconds(0);
    try {
      if (provider === "browser") {
        const r = new BrowserSpeech();
        s.recognition = r;
        r.lang = language;
        r.interimResults = true;
        r.continuous = true;
        // Native recognition owns its input stream. Avoid a second permission
        // request and use the first transcript when speech events are absent.
        r.onspeechstart = () => {
          if (active.current === s && !s.timeout) {
            s.heardSpeech = true;
            onSpeech();
          }
        };
        r.onresult = (e) => {
          if (active.current !== s) return;
          s.text = Array.from(e.results, (part) => part[0].transcript.trim())
            .join(" ")
            .trim();
          if (s.text && !s.heardSpeech) r.onspeechstart();
          onText(s.text, "browser");
        };
        r.onerror = (e) => {
          if (active.current !== s) return;
          if (e.error === "network") {
            cancel();
            onNetworkError(speechError(e.error));
          } else fail(speechError(e.error));
        };
        r.onend = () => {
          if (active.current !== s) return;
          finish();
          if (!s.text) onError("No speech detected. Please try again.");
        };
        r.start();
      } else {
        s.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (active.current !== s) {
          release(s);
          return;
        }
        const r = new MediaRecorder(s.stream);
        s.recorder = r;
        const parts = [];
        r.ondataavailable = (e) => {
          if (e.data.size) parts.push(e.data);
        };
        r.onerror = () => fail("Unable to record audio.");
        r.onstop = async () => {
          release(s);
          if (active.current !== s) return;
          setState("finishing");
          try {
            const file = await wav(new Blob(parts, { type: r.mimeType }));
            if (active.current !== s) return;
            if (provider === "whisper") {
              setState("transcribing");
              const body = new FormData();
              body.set("file", file, "voice.wav");
              body.set("language", language);
              s.request = new AbortController();
              try {
                const data = await api("transcribe", {
                  method: "POST",
                  body,
                  signal: s.request.signal,
                });
                if (active.current !== s) return;
                finish();
                onText(data.transcript, "whisper", data.stt_ms);
              } catch (err) {
                fail(
                  err instanceof TypeError
                    ? "Couldn’t reach the EchoSeek server. Check your connection or type your question."
                    : err.message,
                );
              }
            } else {
              finish();
              onAudio(file);
            }
          } catch {
            fail("Audio conversion failed. Try browser dictation.");
          }
        };
        r.start();
        s.stopMeter = monitorSpeech(s.stream, onSpeech);
      }
      if (active.current !== s) return;
      setState("recording");
      const began = Date.now();
      s.timer = setInterval(() => {
        const count = Math.floor((Date.now() - began) / 1000);
        setSeconds(count);
        if (count >= 30) stop();
      }, 250);
    } catch (err) {
      if (err.name === "NotAllowedError") fail(speechError("not-allowed"));
      else if (err.name === "NotFoundError") fail(speechError("audio-capture"));
      else
        fail(
          "Couldn’t start recording. Check your microphone or type your question.",
        );
    }
  }
  return { state, seconds, start, stop, cancel };
}
