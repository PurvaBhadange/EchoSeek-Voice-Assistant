import { lotusMask } from "./flowers.js";
import { createRenderer } from "./refraction.js";
import { drawKoi } from "./koi.js";
import { createWater, createRefraction } from "./water.js";

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
// Each koi has a quiet stretch of water it returns to after a disturbance.
// Positions, length relative to the school, bearing, colour pattern.
const wide = [
  [0.212, 0.335, 1.06, 0.58, 0],
  [0.145, 0.48, 0.72, -0.8, 1],
  [0.235, 0.585, 0.88, -2.1, 2],
  [0.12, 0.68, 1.02, -0.65, 3],
  [0.752, 0.39, 0.8, 2.4, 1],
  [0.84, 0.28, 1.12, 1.92, 5],
  [0.805, 0.62, 1.08, -1.15, 0],
  [0.9, 0.54, 0.75, 1.7, 4],
  [0.315, 0.87, 0.66, -0.6, 1],
  [0.69, 0.86, 0.78, -2.55, 3],
];
const tall = [
  [0.25, 0.38, 0.8, -0.34, 0],
  [0.86, 0.38, 0.91, 1.8, 1],
  [0.16, 0.54, 1.1, -1.15, 2],
  [0.82, 0.53, 0.92, -2.0, 3],
  [0.135, 0.81, 0.76, 0.12, 1],
  [0.84, 0.89, 1.05, -0.9, 0],
];

export function school(w, h) {
  const base = clamp(Math.min(w * 0.115, h * 0.185), 86, 196);
  return (w / h < 1.05 ? tall : wide).map(
    ([u, v, scale, heading, pattern], i) => ({
      x: u * w,
      y: v * h,
      homeX: u * w,
      homeY: v * h,
      length: base * scale,
      heading,
      pattern,
      phase: i * 2.4,
      turn: 0,
      boost: 0,
      drift: i * 3.8,
      escape: heading,
      speed: base * 0.16,
    }),
  );
}

export function scatter(fish, x, y, strength) {
  fish.forEach((f, i) => {
    f.escape =
      Math.atan2(f.y - y, f.x - x) + 0.27 * Math.sin(i * 3.7 + f.phase);
    f.boost = strength;
  });
}

export function swim(fish, w, h, time, dt) {
  for (const f of fish) {
    const { x, y, length, boost } = f;
    const t = time * 0.44 + f.drift;
    const tx = f.homeX + Math.cos(t) * length * 0.46;
    const ty = f.homeY + Math.sin(t * 1.21) * length * 0.42;
    let dx = (tx - x) / length,
      dy = (ty - y) / length;
    // In the flight phase, turn away from the impact, then coast back.
    if (boost > 0.12) {
      dx = Math.cos(f.escape);
      dy = Math.sin(f.escape);
    }
    for (const other of fish) {
      if (other === f) continue;
      const dist = Math.hypot(x - other.x, y - other.y) || 1;
      const limit = (length + other.length) * 0.34;
      if (dist < limit) {
        const repel = ((1 - dist / limit) * 1.8) / dist;
        dx += (x - other.x) * repel;
        dy += (y - other.y) * repel;
      }
    }
    const margin = length * 0.84;
    // Steer along the bank instead of reflecting the swimming direction.
    dx +=
      (3 * (Math.max(0, margin - x) - Math.max(0, margin - w + x))) / margin;
    dy +=
      (3 * (Math.max(0, margin - y) - Math.max(0, margin - h + y))) / margin;
    const delta = Math.atan2(dy, dx) - f.heading;
    const error = Math.atan2(Math.sin(delta), Math.cos(delta));
    const turnRate = 1.25 + boost * 8;
    const change = clamp(error, -turnRate * dt, turnRate * dt);
    f.heading += change;
    f.turn += (change / (turnRate * dt) - f.turn) * (1 - Math.exp(-dt * 7));
    const target =
      length * (0.18 + Math.min(0.28, Math.hypot(dx, dy) * 0.11) + boost * 2.9);
    f.speed +=
      (target * (Math.abs(error) > 1.3 ? 0.25 : 1) - f.speed) *
      (1 - Math.exp(-dt * 7));
    f.x = clamp(x + Math.cos(f.heading) * f.speed * dt, 0, w);
    f.y = clamp(y + Math.sin(f.heading) * f.speed * dt, 0, h);
    f.phase += dt * (3.3 + (f.speed / length) * 4.2);
    f.boost *= Math.exp(-dt * 1.75);
  }
}

export function createPond(canvas, layer) {
  let renderer = createRenderer(layer),
    slowFrames = 0;
  const c = canvas.getContext("2d", { willReadFrequently: !renderer });
  if (!c) return null;
  let w,
    h,
    fish,
    frame,
    last = 0,
    time = 0,
    paused = false;
  let water, refract, backdrop, shore, lotus;
  const image = new Image();
  image.onload = () => {
    backdrop = image;
    draw();
  };
  function draw(dt = 0) {
    c.clearRect(0, 0, w, h);
    for (const f of fish) {
      // Swim deeper beneath the text so the question stays legible.
      const edge = Math.abs(f.x / w - 0.5);
      const nearForm = clamp(1.9 - Math.abs(f.y / h - 0.69) * 7, 0, 1);
      const fade = 0.09 + (Math.min(0.31, 320 / w) - 0.09) * nearForm;
      const opacity = clamp((edge - fade) * 7, 0.12, 1);
      c.globalAlpha = (0.91 + 0.08 * Math.sin(f.phase * 0.35)) * opacity;
      drawKoi(c, f);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "destination-out";
    c.save();
    c.scale(w, h);
    c.fillStyle = shore;
    c.fillRect(0, 0, 1, 1);
    c.restore();
    c.globalCompositeOperation = "destination-over";
    if (backdrop) lotus.paint(c, backdrop);
    c.globalCompositeOperation = "source-over";
    if (backdrop) lotus.draw(c, backdrop, paused ? 0 : dt, time);
    const rendered =
      water.active && backdrop && renderer?.render(canvas, water);
    if (layer.hidden === !!rendered) layer.hidden = !rendered;
    if (water.active && !rendered) refract();
    if (!water.active) canvas.removeAttribute("data-rippling");
  }
  function setResolution() {
    const scale = Math.min(
      devicePixelRatio,
      2,
      2000 / Math.max(w, h),
      Math.sqrt((renderer ? 1800000 : 900000) / (w * h)),
    );
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    c.setTransform(scale, 0, 0, scale, 0, 0);

    renderer?.resize(canvas, water, w, h);
    refract = createRefraction(c, water, scale);
  }
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    fish = school(w, h);
    water = createWater(w, h);
    setResolution();
    lotus = lotusMask(w, h, water);
    const { src } = lotus;
    if (image.getAttribute("src") !== src) {
      backdrop = null;
      image.src = src;
    }
    c.save();
    c.scale(w, h);
    shore = c.createRadialGradient(
      0.5,
      0.5,
      0.445,
      0.5,
      0.5,
      w > h ? 0.54 : 0.56,
    );
    shore.addColorStop(0, "transparent");
    shore.addColorStop(1, "black");
    c.restore();
    draw();
  }
  function loop(now) {
    frame = requestAnimationFrame(loop);
    const interval = now - last;
    if (interval < (water.active ? 15 : 30)) return;
    // Some browsers provide software WebGL. Switch to the smaller CPU
    // surface on sustained frame drops without resetting the fish or waves.
    slowFrames = !layer.hidden && interval > 50 ? slowFrames + 1 : 0;
    if (renderer && slowFrames >= 5) {
      renderer.destroy();
      renderer = null;
      setResolution();
    }
    const dt = Math.min((now - last) / 1000, 0.05);
    time += dt;
    last = now;
    swim(fish, w, h, time, dt);
    water.advance(Math.min(interval / 1000, 0.1));
    draw(dt);
  }
  function play() {
    cancelAnimationFrame(frame);
    if (!paused && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  }
  // During the dive the canvas is scaled about its centre. Convert
  // pointer positions back to the local CSS pixels used by the simulation.
  function local(x, y, box) {
    return [((x - box.left) * w) / box.width, ((y - box.top) * h) / box.height];
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  document.addEventListener("visibilitychange", play);
  return {
    point(x, y, tap = false) {
      if (!paused)
        lotus.point(...local(x, y, canvas.getBoundingClientRect()), tap);
    },
    leave() {
      lotus.leave();
    },
    impact(x, y, power = 1) {
      if (paused) return;
      [x, y] = local(x, y, canvas.getBoundingClientRect());
      if (lotus.covers(x, y)) return;
      water.disturb(x, y, power);
      canvas.setAttribute("data-rippling", "");
      scatter(fish, x, y, power);
    },
    trail(x0, y0, x, y) {
      if (paused) return;
      const box = canvas.getBoundingClientRect();
      [x0, y0] = local(x0, y0, box);
      [x, y] = local(x, y, box);
      if (lotus.covers(x0, y0) || lotus.covers(x, y)) return;
      water.trail(x0, y0, x, y);
      if (water.active) canvas.setAttribute("data-rippling", "");
    },
    pause(value) {
      paused = value;
      if (value) {
        lotus.leave(true);
        water.clear();
        draw();
      }
      play();
    },
    destroy() {
      image.onload = null;
      renderer?.destroy();
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", play);
    },
  };
}
