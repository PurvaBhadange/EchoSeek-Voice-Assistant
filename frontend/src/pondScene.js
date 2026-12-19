import { drawKoi } from "./koi.js";

const TAU = Math.PI * 2;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
// Each koi has a quiet stretch of water it returns to after a disturbance.
// Positions, length relative to the school, bearing, colour pattern.
const wide = [
  [0.212, 0.335, 1.06, 0.58, 0],
  [0.145, 0.48, 0.72, -0.8, 1],
  [0.28, 0.59, 0.88, -2.1, 2],
  [0.12, 0.68, 1.02, -0.65, 3],
  [0.752, 0.39, 0.8, 2.4, 1],
  [0.84, 0.28, 1.12, 1.92, 5],
  [0.78, 0.62, 1.08, -1.15, 0],
  [0.9, 0.54, 0.75, 1.7, 4],
  [0.38, 0.85, 0.66, -0.6, 1],
  [0.65, 0.84, 0.78, -2.55, 3],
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

function ripple(c, impact, age) {
  const { x, y, power, size } = impact;
  c.save();
  c.translate(x, y);
  // Each wave has a dark trough and a narrow crest that catches the light.
  for (let i = 0; i < 5; i++) {
    const t = age - i * 0.125;
    if (t <= 0 || t > 2.1) continue;
    const r = size * (1 - Math.exp(-t * 1.35));
    c.globalAlpha = (1 - t / 2.1) ** 2 * power * (1 - i * 0.095);
    const light = c.createLinearGradient(-r, -r, r, r);
    light.addColorStop(0, "#fff8ca");
    light.addColorStop(0.28, "#c7f8ff55");
    light.addColorStop(0.57, "#b4faffbb");
    light.addColorStop(0.78, "#fffbe9");
    light.addColorStop(1, "#84d9e177");
    c.beginPath();
    for (let j = 0; j <= 108; j++) {
      const a = (TAU * j) / 108;
      const edge =
        r *
        (1 +
          0.009 * Math.sin(a * 7 + t * 4) +
          0.004 * Math.sin(a * 13 - t * 5));
      c.lineTo(Math.cos(a) * edge, Math.sin(a) * edge * 0.96);
    }
    c.closePath();
    c.strokeStyle = "#001a3966";
    c.lineWidth = 8 - t * 3;
    c.stroke();
    c.strokeStyle = light;
    c.lineWidth = 2.3 - t * 0.8;
    c.stroke();
    c.scale(0.987, 0.987);
  }
  if (age < 0.8) {
    // Ballistic droplets around the point of entry.
    c.globalAlpha = 1 - age / 0.8;
    for (let j = 0; j < 32; j++) {
      const a = j * 2.4;
      const distance = size * (0.06 + age * (0.24 + 0.12 * Math.sin(j * 9)));
      const px = Math.cos(a) * distance;
      const py = Math.sin(a) * distance - size * 0.35 * age * (0.8 - age);
      c.fillStyle = j % 3 ? "#baf2ffae" : "#fffbe4";
      c.beginPath();
      c.arc(px, py, 1 + (j % 4) * 0.67, 0, TAU);
      c.fill();
    }
  }
  c.restore();
}

export function createPond(canvas) {
  const c = canvas.getContext("2d");
  if (!c) return null;
  let w,
    h,
    fish,
    frame,
    last = 0,
    time = 0,
    paused = false;
  const impacts = [];
  function draw() {
    c.clearRect(0, 0, w, h);
    for (const f of fish) {
      // Swim deeper beneath the text so the question stays legible.
      const edge = Math.abs(f.x / w - 0.5);
      const opacity = clamp((edge - 0.09) * 5.8, 0.16, 1);
      c.globalAlpha = (0.91 + 0.08 * Math.sin(f.phase * 0.35)) * opacity;
      drawKoi(c, f);
    }
    c.globalAlpha = 1;
    for (let i = impacts.length - 1; i >= 0; i--) {
      const age = time - impacts[i].at;
      if (age >= 2.65) impacts.splice(i, 1);
      else ripple(c, impacts[i], age);
    }
    if (!impacts.length && canvas.hasAttribute("data-rippling"))
      canvas.removeAttribute("data-rippling");
  }
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio, 2, 2200 / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    fish = school(w, h);
    impacts.length = 0;
    draw();
  }
  function loop(now) {
    frame = requestAnimationFrame(loop);
    if (now - last < 1000 / 36) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    time += dt;
    last = now;
    swim(fish, w, h, time, dt);
    draw();
  }
  function play() {
    cancelAnimationFrame(frame);
    if (!paused && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  document.addEventListener("visibilitychange", play);
  return {
    impact(x, y, power = 1) {
      if (paused) return;
      if (impacts.length >= 5) impacts.shift();
      impacts.push({
        x,
        y,
        at: time,
        power,
        size: Math.min(w, h) * 0.43 * power,
      });
      canvas.setAttribute("data-rippling", "");
      scatter(fish, x, y, power);
    },
    pause(value) {
      paused = value;
      if (value) {
        impacts.length = 0;
        draw();
      }
      play();
    },
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", play);
    },
  };
}
