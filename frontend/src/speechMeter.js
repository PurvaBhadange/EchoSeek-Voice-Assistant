// Use the existing recording stream. The analyser has no output to speakers
// and keeps just one local window of samples. A sustained onset fires once.
export function monitorSpeech(stream, onSpeech) {
  let context, timer;
  function release() {
    clearInterval(timer);
    if (context && context.state !== "closed") context.close().catch(() => {});
  }
  try {
    context = new AudioContext();
    const input = context.createMediaStreamSource(stream);
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 950;
    filter.Q.value = 0.35;
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    input.connect(filter).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let floor = 0.003,
      voiced = 0,
      quiet = 0,
      speaking = false;
    if (context.state === "suspended") context.resume().catch(release);
    timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let energy = 0;
      for (const sample of samples) energy += sample * sample;
      const rms = Math.sqrt(energy / samples.length);
      if (rms > Math.max(0.008, floor * 2.8)) {
        quiet = 0;
        if (++voiced >= 2 && !speaking) {
          speaking = true;
          onSpeech();
        }
      } else {
        voiced = 0;
        if (++quiet >= 15) speaking = false;
        if (!speaking) floor += (rms - floor) * 0.06;
      }
    }, 25);
  } catch {
    // An unavailable analyser must not stop dictation.
    release();
  }
  return release;
}
