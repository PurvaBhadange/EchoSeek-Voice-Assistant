// Coordinates in depth.webp. Only the top of the pond sees the underside
// of the water. Below this band we only see the light travelling through it.
const width = 1024,
  rows = 192;
const clamp = (v) => Math.max(0, Math.min(1, v));
const { sin, cos } = Math;

// Four crossing wave trains. Shorter ripples oscillate faster (omega² = gk).
// Use a shared phase table for the normals and the illumination below them.
const cycle = 4096;
const sine = Float32Array.from({ length: cycle }, (_, i) =>
  sin((i * 2 * Math.PI) / cycle),
);
const wave = (phase) => sine[phase & (cycle - 1)];
function train(wavelength, angle) {
  const k = cycle / wavelength;
  return {
    dx: k * cos(angle),
    dz: k * sin(angle),
    speed: 2.55 * Math.sqrt(k * cycle),
  };
}
const swell = train(205, 0.56),
  cross = train(118, 2.34),
  ripple = train(72, 1.16),
  capillary = train(39, -2.68);

// Feather the boundaries of the pads and stalks. They sit between the
// viewer and the moving surface, so they must occlude its reflections.
function openWater(x, y) {
  const pad = ((x - 672 + y * 0.51) / 125) ** 2 + ((y - 30) / 53) ** 2;
  const stem = Math.abs(x - 718 - y * 0.97);
  const edge = Math.min(
    (pad - 1) * 38,
    stem - 8,
    Math.max(840 + 0.52 * y - x, y - 136),
    Math.abs(x - 882 - 0.5 * y) - 7,
    Math.abs(x - 920 - 0.43 * y) - 6,
    Math.abs(x - 994 - 0.13 * y) - 6,
    Math.hypot((x - 858) * 0.48, y - 109) - 27,
  );
  return (
    clamp(edge / 10) *
    clamp((rows - 1 - y) / 59) *
    clamp(y / 12) *
    clamp(Math.min(x, width - 1 - x) / 24)
  );
}

export function waterCeiling(image) {
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = rows;
  const ctx = layer.getContext("2d");
  ctx.drawImage(image, 0, 0, width, width * 1.5);
  const source = ctx.getImageData(0, 0, width, rows).data;
  const frame = ctx.createImageData(width, rows);
  const out = frame.data;
  out.set(source);
  const water = new Float32Array(width * rows);
  for (let i = 0; i < water.length; i++) {
    water[i] = openWater(i % width, Math.floor(i / width));
  }

  return (c, t, ox, oy, span) => {
    const band = (rows * span) / width;
    if (oy + band <= 0) return;
    // Project the sloping view onto the horizontal wave plane. Each
    // scanline travels farther across it as we approach the horizon.
    const first = Math.max(0, Math.floor((-oy * width) / span) - 1);
    for (let y = first; y < rows; y++) {
      const perspective = 1 + y * 0.003;
      const z = 3.6 * y * perspective;
      const phase = (w) => w.dz * z - w.dx * 660 * perspective - w.speed * t;
      let a = phase(swell),
        b = phase(cross),
        d = phase(ripple),
        e = phase(capillary);
      for (
        let x = 0;
        x < width;
        x++,
          a += swell.dx * perspective,
          b += cross.dx * perspective,
          d += ripple.dx * perspective,
          e += capillary.dx * perspective
      ) {
        const i = y * width + x;
        const weight = water[i] / perspective;
        if (!weight) continue;
        const u = wave(a),
          v = wave(b),
          r = wave(d + 455 * u - 235 * v),
          s = wave(e + 515 * v + 283 * r);
        // Small-angle refraction from the two components of the slope.
        const nx = 7 * u - 4 * v + 1.6 * r - 1.4 * s;
        const nz = 2 * u + 1.8 * v + 1.3 * r - 0.4 * s;
        const sx = x + nx * weight,
          sy = y + nz * weight;
        const ix = Math.floor(sx),
          iy = Math.floor(sy);
        const fx = sx - ix,
          fy = sy - iy;
        const sample = (iy * width + ix) * 4;
        // Bright facets catch sunlight briefly as they turn towards it.
        const glint = Math.max(0, r + s - 0.83);
        const focus =
          1 +
          weight *
            (0.12 * r - 0.14 * v + 0.08 * s + 0.09 * u + 0.62 * glint * glint);
        for (let channel = 0; channel < 3; channel++) {
          const p = sample + channel,
            q = p + 4 * width;
          const top = source[p] * (1 - fx) + source[p + 4] * fx;
          const bottom = source[q] * (1 - fx) + source[q + 4] * fx;
          out[4 * i + channel] = (top * (1 - fy) + bottom * fy) * focus;
        }
      }
    }
    ctx.putImageData(frame, 0, 0, 0, first, width, rows - first);
    c.drawImage(layer, ox, oy, span, band);
  };
}

// Trace a fan of rays back to the sunlit patch between the pads. Light
// concentrates under crests, with softer shadows between adjacent shafts.
export function shaftLight(ctx) {
  const { width: w, height: h } = ctx.canvas;
  const frame = ctx.createImageData(w, h);
  const rgba = frame.data;
  const fan = new Float32Array(1024);
  return (t, ox, oy, span, viewWidth, viewHeight) => {
    for (let i = 0; i < fan.length; i++) {
      const slope = i / 400 - 1.95;
      const x = slope * 365;
      const a = wave(swell.dx * x - swell.speed * t);
      const b = wave(cross.dx * x - cross.speed * t);
      const r = wave(ripple.dz * x - ripple.speed * t + 385 * a);
      const fine = wave(capillary.dx * x - capillary.speed * t + 440 * b);
      const aperture = clamp((1.08 - Math.abs(slope + 0.58)) * 2.4);
      fan[i] =
        aperture *
        (0.075 * a + 0.072 * b + 0.048 * r + 0.042 * fine + 0.07 * r * fine);
    }
    const scale = width / span;
    const origin = 842 + 6 * wave(-swell.speed * t);
    const dx = (viewWidth * scale) / w;
    for (let y = 0; y < h; y++) {
      const depth = (((y + 0.5) * viewHeight) / h - oy) * scale;
      const strength =
        clamp((depth - 23) / 67) / (1 + (depth * depth) / 166000);
      const step = (400 * dx) / (depth + 22);
      let ray = 780 + ((0.5 * dx - ox * scale - origin) * 400) / (depth + 22);
      for (let x = 0; x < w; x++, ray += step) {
        const i = (y * w + x) * 4;
        const value =
          ray > 0 && ray < fan.length ? strength * fan[Math.floor(ray)] : 0;
        const bright = value > 0;
        rgba[i] = bright ? 255 : 0;
        rgba[i + 1] = bright ? 231 : 31;
        rgba[i + 2] = bright ? 152 : 37;
        rgba[i + 3] = 255 * Math.abs(value) * (bright ? 1 : 2.1);
      }
    }
    ctx.putImageData(frame, 0, 0);
  };
}
