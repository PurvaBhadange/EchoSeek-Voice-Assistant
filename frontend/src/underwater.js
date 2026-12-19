import { makeSwimmers } from "./swimmers";

const { sin, cos, PI } = Math;
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const fraction = (x) => x - Math.floor(x);
const seed = (i) => fraction(sin(i * 127.13 + 37.735) * 43758.5453);

// Sunlight concentrates where waves bend neighbouring rays together.
// Sample the curvature of crossing waves on a small grid over the stones.
function floorLight() {
  const map = document.createElement("canvas");
  map.width = 320;
  map.height = 64;
  const ctx = map.getContext("2d");
  const pixels = ctx.createImageData(map.width, map.height);
  const rgba = pixels.data;
  const a = new Float32Array(map.width),
    b = new Float32Array(map.width);
  return (c, t, w, h, top) => {
    for (let x = 0; x < map.width; x++) {
      a[x] = sin(x * 0.15 + t * 0.87);
      b[x] = sin(x * 0.28 - t * 0.64);
    }
    let p = 0;
    for (let y = 0; y < map.height; y++) {
      const v = y / map.height;
      const row = y * (1 - v * 0.32);
      const ripple = sin(row * 0.76 + t);
      for (let x = 0; x < map.width; x++) {
        const wave = a[x] + sin(row * 0.43 + 1.3 * b[x] + t * 0.58);
        const bend = ripple + sin(x * 0.22 + row * 0.36 - t * 0.4);
        const focus = Math.abs(1 - 0.63 * wave) * Math.abs(1 - 0.68 * bend);
        rgba[p++] = 255;
        rgba[p++] = 221;
        rgba[p++] = 130;
        rgba[p++] = (80 * v) / (1 + 400 * focus * focus);
      }
    }
    ctx.putImageData(pixels, 0, 0);
    c.save();
    c.globalCompositeOperation = "lighter";
    c.drawImage(map, 0, top, w, h * 0.42);
    c.restore();
  };
}

// One vertical world, seen from a camera moving down and gently across the
// pond. Everything uses the same clock even when it leaves the viewport.
export function createDive(canvas) {
  const c = canvas.getContext("2d");
  if (!c) return;
  const swim = makeSwimmers();
  const glints = floorLight();
  const light = new Image();
  let previousDepth;
  const surface = document.querySelectorAll(".pond,.water-layer");
  const motion = document.querySelector(".motion");
  let width,
    height,
    mobile,
    scale,
    frame,
    clock = 0,
    last = 0,
    camera = 0,
    target = 0;
  let paused = motion.getAttribute("aria-pressed") === "true";
  let pointerX = -1,
    pointerY = -1,
    startled = -10;
  const fish = [
    // crossing depth, horizontal station, elevation, size, colour, direction
    [1, 0.73, 0.46, 0.33, false, 1],
    [1, 0.81, 0.69, 0.18, true, 1],
    [1.49, 0.5, 0.44, 0.12, false, -1],
    [2, 0.26, 0.54, 0.3, true, -1],
    [2, 0.16, 0.31, 0.14, false, -1],
    [2.55, 0.69, 0.5, 0.13, true, 1],
    [3, 0.09, 0.68, 0.14, false, -1],
    [3, 0.89, 0.41, 0.11, true, 1],
  ].map(([depth, x, y, size, gold, dir], i) => ({
    depth,
    x,
    y,
    size,
    gold,
    dir,
    phase: i * 3.3,
    dx: 0,
    dy: 0,
  }));
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    mobile = width <= 800 || width <= height;
    scale = Math.min(
      devicePixelRatio,
      2,
      Math.sqrt(1900000 / (width * height)),
    );
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    request();
  }
  function paintLight(t, x, y) {
    c.save();
    c.translate(x, y);
    c.globalCompositeOperation = "screen";
    const span = height - y;
    // Moving surface facets focus the light into broad, tapering shafts.
    for (let i = 0; i < 11; i++) {
      const angle = (i - 3) * 0.087 + 0.045 * sin(0.37 * t + i * 1.7);
      c.save();
      c.rotate(angle);
      const radius = span * (0.036 + seed(i) * 0.116);
      const g = c.createLinearGradient(-radius, 0, radius, 0);
      g.addColorStop(0, "#ffeeb000");
      g.addColorStop(0.46, "#ffedb3");
      g.addColorStop(1, "#fff7b000");
      c.globalAlpha =
        (0.018 + 0.029 * (0.5 + 0.5 * sin(t * 0.9 + i * 6.8))) *
        (1 - 0.7 * clamp((camera - 1) / 2));
      c.fillStyle = g;
      c.beginPath();
      c.rect(-radius, 0, radius * 2, span * 1.9);
      c.fill();
      c.restore();
    }
    c.restore();
  }
  function shoals(t) {
    // Neighbours follow the same curved streamline, with a small phase lag.
    for (let group = 0; group < 5; group++) {
      const dir = group % 2 ? 1 : -1;
      const centre =
        (fraction(t * 0.038 + group * 0.36 + 0.2) * 1.9 - 0.45) * width;
      const level = 1.04 + group * 0.47;
      for (let i = 0; i < 16; i++) {
        const x =
          (dir === 1 ? centre : width - centre) -
          dir * (i * 0.019 + seed(i) * 0.08) * width;
        const y =
          (0.29 +
            (level - camera) * 0.94 +
            0.13 * sin((x / width) * 4 + t * 0.38 + group * 3) +
            0.15 * (seed(i + 30) - 0.5)) *
          height;
        if (y < -50 || y > height + 50 || x < -80 || x > width + 80) continue;
        const s = Math.min(width, height * 1.6) * (0.018 + 0.03 * seed(i + 10));
        c.save();
        c.translate(x, y);
        c.scale(-dir * s, s);
        c.rotate(-dir * 0.14 * cos((x / width) * 4 + t * 0.38 + group * 3));
        c.globalAlpha = 0.28 + 0.32 * seed(i + 40);
        const g = c.createLinearGradient(0, -0.1, 0, 0.1);
        g.addColorStop(0, "#10383f");
        g.addColorStop(0.4, "#ffecab");
        g.addColorStop(0.58, "#b0dbdc");
        g.addColorStop(1, "#21626a");
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(0.14, -0.18, 0.51, -0.07, 0.75, -0.02);
        const tail = 0.074 * sin(t * 6 + i);
        c.lineTo(1, tail - 0.12);
        c.lineTo(0.91, tail);
        c.lineTo(1, tail + 0.12);
        c.lineTo(0.75, 0.02);
        c.bezierCurveTo(0.46, 0.07, 0.15, 0.17, 0, 0);
        c.fill();
        c.fillStyle = "#123238";
        c.beginPath();
        c.arc(0.1, 0, 0.021, 0, 2 * PI);
        c.fill();
        c.restore();
      }
    }
  }
  function koi(t, dt) {
    for (const f of fish) {
      const { depth, x, y, size, gold, dir, phase } = f;
      const cycle = t * (0.38 + size * 0.21) + phase;
      const perspective = 1 + 0.105 * sin(cycle);
      const station = mobile ? 0.5 + (x - 0.5) * 0.74 : x;
      const row = mobile && depth <= 2 ? 0.242 + (y - 0.45) * 0.56 : y;
      const length =
        Math.min(width * (mobile ? 1.43 : 1), height * 1.82) *
        size *
        perspective;
      const px =
        (station + dir * (0.061 * cos(cycle) + 0.02 * sin(cycle * 0.73))) *
        width;
      const py =
        (row +
          (depth - camera) * (1.04 + size * 0.46) +
          0.046 * sin(cycle * 1.32)) *
        height;
      if (Math.abs(py - height * 0.5) > height * 0.5 + length * 0.6) continue;
      const awayX = px - pointerX,
        awayY = py - pointerY;
      const d = Math.hypot(awayX, awayY) || 1;
      const force =
        clamp(1 - d / (length * 0.64 + 85)) *
        clamp(1 - (clock - startled) / 1.45);
      const follow = 1 - Math.exp(-dt * (force > 0 ? 6 : 1.45));
      f.dx += (((force * awayX) / d) * length * 0.87 - f.dx) * follow;
      f.dy += (((force * awayY) / d) * length * 0.63 - f.dy) * follow;
      const turn = sin(cycle * 0.93) * 0.45;
      const angle =
        0.17 * sin(cycle + 0.45) +
        0.055 * sin(t * 1.21 + phase) -
        ((dir * f.dy) / length) * 0.45;
      c.save();
      c.globalAlpha = (0.87 + 0.1 * sin(cycle)) * (size < 0.15 ? 0.72 : 1);
      c.translate(px + f.dx, py + f.dy);
      c.scale(dir, 1);
      swim(
        c,
        0,
        0,
        length,
        angle,
        t * (3.1 + size * 2) + phase + force * 2,
        gold,
        turn,
      );
      c.restore();
    }
  }
  function suspended(t) {
    c.save();
    for (let i = 0; i < 300; i++) {
      const z = 0.4 + seed(i + 10) * 1.4;
      const a = seed(i + 30) * 2 * PI;
      const x = width * seed(i) + 14 * z * sin(a + t * 0.32);
      const bubble = i % 10 === 0;
      const speed = bubble ? 0.035 : 0.007;
      const y =
        (fraction(seed(i + 20) - speed * t * z - camera * 0.41 * z) * 2.4 -
          0.7) *
        height;
      if (y < -15 || y > height + 15) continue;
      const radius = z * (bubble ? 4.2 + 5 * (1 - smooth(camera)) : 0.95);
      c.globalAlpha = 0.15 + 0.35 * (0.5 + 0.5 * sin(t + a * 4));
      if (bubble) {
        c.globalAlpha += 0.22;
        const g = c.createRadialGradient(x, y, 0, x, y, radius);
        g.addColorStop(0, "#00233217");
        g.addColorStop(0.68, "#09262d40");
        g.addColorStop(0.93, "#a4e3ff90");
        g.addColorStop(1, "#ecffff35");
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, radius, 0, 2 * PI);
        c.fill();
        c.strokeStyle = "#efffff";
        c.lineWidth = 0.8;
        c.beginPath();
        c.arc(x, y, radius * 0.76, 3.84, 5.22);
        c.stroke();
      } else {
        c.fillStyle = i % 3 ? "#c3faff" : "#ffe395";
        c.beginPath();
        c.arc(x, y, radius, 0, 2 * PI);
        c.fill();
      }
    }
    c.restore();
  }
  function grass(t) {
    const y = (1.04 + (3 - camera) * 1.52) * height;
    if (y > height * 1.75) return;
    for (let i = 0; i < 28; i++) {
      const dir = i % 2 ? -1 : 1;
      const x = (dir === 1 ? 0 : width) + dir * width * 0.1 * seed(i + 80);
      const h = height * (0.11 + 0.4 * seed(i + 20));
      const sway =
        h * (0.14 * sin(t * 0.67 + i * 0.2) + 0.14 * sin(t * 0.9) + 0.12);
      c.save();
      c.translate(x, y);
      c.scale(dir, 1);
      const blade = c.createLinearGradient(0, 0, sway, -h);
      blade.addColorStop(0, "#021c21");
      blade.addColorStop(0.68, "#144435ef");
      blade.addColorStop(1, i % 3 ? "#678441b0" : "#999849be");
      c.fillStyle = blade;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(
        h * 0.11,
        -h * 0.38,
        sway - h * 0.28,
        -h * 0.79,
        sway,
        -h,
      );
      c.bezierCurveTo(
        sway - h * 0.18,
        -h * 0.71,
        h * 0.14,
        -h * 0.3,
        h * 0.025,
        0,
      );
      c.fill();
      c.lineWidth = 0.65;
      c.strokeStyle = "#b2b84b91";
      c.stroke();
      c.restore();
    }
  }
  function paint(dt) {
    const t = clock;
    // Track a single tall environment past the lens. The vertical field of
    // view varies with aspect ratio; anchor the last frame to the stones.
    // Ease into vertical motion as we pass through the surface.
    const dive = Math.max(0, camera - 0.76);
    const descent = (dive < 0.4 ? (dive * dive) / 0.8 : dive - 0.2) / 2.04;
    const mapHeight = Math.max(width * 1.5, height * (mobile ? 2.45 : 2.24));
    const mapWidth = mapHeight / 1.5;
    const pan = mobile
      ? 0.95 - 0.88 * smooth((camera - 1) * 1.1) + 0.44 * smooth(camera - 2)
      : 0.5;
    const ox = (width - mapWidth) * pan;
    const oy = (height - mapHeight) * descent;
    c.clearRect(0, 0, width, height);
    if (light.naturalWidth) c.drawImage(light, ox, oy, mapWidth, mapHeight);
    paintLight(t, ox + 0.81 * mapWidth, oy + 0.03 * mapHeight);
    const floor = oy + mapHeight - 0.42 * height;
    if (floor < height) glints(c, t, width, height, floor);
    shoals(t);
    koi(t, dt);
    grass(t);
    suspended(t);
    if (!mobile) {
      const left = 1 - smooth((camera - 1.15) / 0.65);
      const shade = c.createRadialGradient(
        width * (0.78 - 0.55 * left),
        height * 0.57,
        0,
        width * (0.78 - 0.55 * left),
        height * 0.57,
        width * 0.37,
      );
      shade.addColorStop(0, "#001b2baa");
      shade.addColorStop(0.48, "#001b2b77");
      shade.addColorStop(1, "#001b2b00");
      c.globalAlpha = 1 - smooth((camera - 2.15) / 0.62);
      c.fillStyle = shade;
      c.fillRect(0, 0, width, height);
      c.globalAlpha = 1;
    } else {
      const shade = c.createLinearGradient(0, 0, 0, height);
      shade.addColorStop(0, "#001d2b00");
      shade.addColorStop(0.3, "#001d2b00");
      shade.addColorStop(0.52, "#001d2b94");
      shade.addColorStop(1, "#001d2b6b");
      c.fillStyle = shade;
      c.fillRect(0, 0, width, height);
    }
  }
  function tick(now) {
    frame = 0;
    if (!paused && target === camera && now - last < 30) return request();
    const dt = Math.min(0.07, (now - last) * 0.001);
    last = now;
    if (!paused) clock += dt;
    camera += (target - camera) * (paused ? 1 : 1 - Math.exp(-dt * 13));
    if (Math.abs(target - camera) < 0.0003) camera = target;
    const submerged = smooth((camera - 0.09) / 0.57);
    if (previousDepth !== camera) {
      previousDepth = camera;
      canvas.style.opacity = submerged;
      canvas.dataset.depth = camera.toFixed(4);
      for (const node of surface) {
        node.style.transform =
          paused || camera === 0
            ? ""
            : "scale(" + (1 + smooth(camera / 0.87) * 0.64) + ")";
        node.style.visibility = submerged === 1 ? "hidden" : "";
      }
    }
    if (submerged > 0) paint(paused ? 0 : dt);
    if (target !== camera || (!paused && submerged > 0)) request();
  }
  function request() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function disturb(event) {
    if (paused || camera < 0.6) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    startled = clock;
  }
  function pause() {
    previousDepth = undefined;
    paused = motion.getAttribute("aria-pressed") === "true";
    request();
  }
  const observer = new MutationObserver(pause);
  observer.observe(motion, { attributeFilter: ["aria-pressed"] });
  const size = new ResizeObserver(resize);
  size.observe(canvas);
  light.onload = request;
  light.src = "/depth.webp";
  window.addEventListener("pointermove", disturb, { passive: true });
  window.addEventListener("pointerdown", disturb, { passive: true });
  document.addEventListener("visibilitychange", request);
  resize();
  return {
    seek(depth) {
      target = depth;
      request();
    },
    destroy() {
      observer.disconnect();
      size.disconnect();
      light.onload = null;
      window.removeEventListener("pointermove", disturb);
      window.removeEventListener("pointerdown", disturb);
      document.removeEventListener("visibilitychange", request);
      cancelAnimationFrame(frame);
    },
  };
}
