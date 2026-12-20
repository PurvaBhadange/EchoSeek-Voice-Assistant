import { wheelGlide } from "./glide";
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
    let glide;
    const scene = createDive(document.querySelector(".underwater"), (now) =>
      glide?.advance(now),
    );
    const root = document.documentElement;
    let stops, anchors, threshold, current, previousY;
    function draw() {
      const y = window.scrollY;
      if (previousY === y) return;
      if (previousY === undefined || previousY < 60 || y < 60) {
        header.style.setProperty("--veil", Math.min(1, Math.max(0, y / 60)));
      }
      previousY = y;
      const depth = depthAt(stops, y);
      header.style.setProperty("--depth", depth / (stops.length - 1));
      scene?.seek(depth);
      const active = Math.max(
        0,
        anchors.findLastIndex((top) => top <= y + threshold),
      );
      if (current !== active) {
        current = active;
        setCurrent(levels[active].id);
      }
    }
    // Read layout on content/viewport changes only. A scroll frame needs
    // just the offset so the content and the lens share one position.
    function measure() {
      const top = header.offsetHeight;
      root.style.setProperty("--header", top + "px");
      const y = window.scrollY;
      anchors = levels.map(
        (level) => level.getBoundingClientRect().top + y - top,
      );
      stops = anchors.slice();
      const last = stops.length - 1;
      stops[last] = Math.max(stops[last], root.scrollHeight - innerHeight);
      threshold = (innerHeight - top) * 0.5;
      previousY = undefined;
      draw();
    }
    const sizes = new ResizeObserver(measure);
    [header, ...levels].forEach((node) => sizes.observe(node));
    measure();
    if (scene) glide = wheelGlide(draw, scene.request);
    window.addEventListener("scroll", draw, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      glide?.destroy();
      sizes.disconnect();
      scene?.destroy();
      window.removeEventListener("scroll", draw);
      window.removeEventListener("resize", measure);
      root.style.removeProperty("--header");
    };
  }, [ready]);
  return current;
}
