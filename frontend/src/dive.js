import { createDive } from "./underwater";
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

// Interpolate scroll distance with a monotone cubic. The speed on either
// side of a section boundary is the same, even when long results change
// the distance between the anchors.
export function depthAt(stops, y) {
  const end = stops.length - 1;
  if (y <= stops[0]) return 0;
  if (y >= stops[end]) return end;
  const i = stops.findIndex((s) => s > y) - 1;
  const span = stops[i + 1] - stops[i];
  const t = (y - stops[i]) / span;
  const start = i === 0 ? 1 : (2 * span) / (stops[i + 1] - stops[i - 1]);
  const finish = i + 1 === end ? 1 : (2 * span) / (stops[i + 2] - stops[i]);
  return (
    i + t + (start - 1) * t * (1 - t) ** 2 - (finish - 1) * t * t * (1 - t)
  );
}

export function useDive(ready) {
  const [current, setCurrent] = useState("Ask");
  useEffect(() => {
    if (!ready) return;
    const header = document.querySelector("header");
    const levels = [...document.querySelectorAll(".level")];
    const scene = createDive(document.querySelector(".underwater"));
    const root = document.documentElement;
    let frame;
    function draw() {
      frame = null;
      const top = header.offsetHeight;
      const y = window.scrollY;
      const stops = levels.map(
        (level) => level.getBoundingClientRect().top + y - top,
      );
      const last = stops.length - 1;
      // Keep the camera moving to the foot of a long document list.
      stops[last] = Math.max(stops[last], root.scrollHeight - innerHeight);
      const depth = depthAt(stops, y);
      root.style.setProperty("--header", top + "px");
      header.style.setProperty("--depth", depth / last);
      scene?.seek(depth);
      const active = levels.findLastIndex(
        (level) =>
          level.getBoundingClientRect().top <= top + (innerHeight - top) * 0.5,
      );
      setCurrent(levels[Math.max(0, active)].id);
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
      scene?.destroy();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      root.style.removeProperty("--header");
    };
  }, [ready]);
  return current;
}
