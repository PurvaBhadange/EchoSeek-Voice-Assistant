import { useEffect, useState } from "react";

export function navigate(name) {
  const section = document.getElementById(name);
  if (!section) return;
  section.focus({ preventScroll: true });
  section.scrollIntoView({
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}

// Anchor each scene to the last viewport before its section. Long answers,
// open entries and uploads can grow without stretching the transition.
export function useDive(ready) {
  const [current, setCurrent] = useState("Ask");
  useEffect(() => {
    if (!ready) return;
    const header = document.querySelector("header");
    const levels = [...document.querySelectorAll(".level")];
    const layers = [...document.querySelectorAll(".scenery")];
    const root = document.documentElement;
    let frame;
    function draw() {
      frame = null;
      const top = header.offsetHeight;
      const height = Math.max(innerHeight - top, 1);
      const offsets = levels.map(
        (level) => level.getBoundingClientRect().top - top,
      );
      let active = 0;
      let progress = 0;
      root.style.setProperty("--header", top + "px");
      layers.forEach((layer, i) => {
        const distance = offsets[i + 1] / height;
        const t = Math.min(1, Math.max(0, 1 - distance));
        progress += t;
        if (distance <= 0.5) active = i + 1;
        // Reveal the next depth from below, with a soft overlap as it rises.
        layer.style.setProperty("--reveal", t * 100 + "%");
        layer.style.opacity = Math.min(t * 4, 1);
        layer.style.setProperty(
          "--drift",
          Math.max(-1, Math.min(distance, 1)) * (distance > 0 ? 40 : 5) + "%",
        );
      });
      header.style.setProperty("--depth", progress / layers.length);
      setCurrent(levels[active].id);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    const sizes = new ResizeObserver(schedule);
    [header, ...levels].forEach((node) => sizes.observe(node));
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    draw();
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      root.style.removeProperty("--header");
    };
  }, [ready]);
  return current;
}
