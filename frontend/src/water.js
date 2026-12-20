// Height and vertical velocity live on a coarser grid than the artwork.
// A fixed time step keeps wave speed independent of pointer and display rates.
const STEP = 1 / 90;
export function createWater(width, height) {
  const cell = Math.max(3, Math.max(width, height) / 420);
  const cols = Math.ceil(width / cell) + 4;
  const rows = Math.ceil(height / cell) + 4;
  const size = cols * rows;
  const heightMap = new Float32Array(size);
  const velocity = new Float32Array(size);
  const speed = new Float32Array(size);
  const damping = new Float32Array(size);
  let remaining = 0,
    elapsed = 0;
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const i = y * cols + x;
      // Small depth variations break up the wavefront. Banks absorb energy.
      speed[i] =
        0.062 +
        0.005 * Math.sin(x * 0.19 + y * 0.12) +
        0.006 * Math.cos(x * 0.08 - y * 0.24);
      const shore = Math.min(x, y, cols - 1 - x, rows - 1 - y);
      damping[i] = 0.975 - 0.29 * Math.max(0, 1 - shore / 12) ** 2;
    }
  }

  function setCover(rgba) {
    for (let i = 0; i < size; i++) {
      if (rgba[4 * i + 3]) damping[i] = 0;
    }
  }

  function push(x, y, radius, power) {
    const cx = x / cell + 2,
      cy = y / cell + 2,
      r = radius / cell;
    for (
      let j = Math.max(1, Math.floor(cy - 3 * r));
      j <= Math.min(rows - 2, cy + 3 * r);
      j++
    ) {
      for (
        let k = Math.max(1, Math.floor(cx - 3 * r));
        k <= Math.min(cols - 2, cx + 3 * r);
        k++
      ) {
        const d = ((k - cx) ** 2 + (j - cy) ** 2) / (r * r);
        // Water displaced at the centre rises around the moving finger.
        const i = j * cols + k;
        if (!damping[i]) continue;
        velocity[i] = Math.max(
          -3,
          Math.min(3, velocity[i] - power * (1 - d) * Math.exp(-d)),
        );
      }
    }
    remaining = 2.45;
  }

  function disturb(x, y, power) {
    const r = Math.min(17, cell * 4.3);
    push(x, y, r, 1.6 * power);
    push(x - r * 0.7, y + r * 0.4, r * 0.62, 0.78 * power);
    push(x + r * 0.8, y + r * 0.38, r * 0.46, 0.55 * power);
  }

  // Integrate pressure along the stroke, even between sparse input events.
  function trail(x0, y0, x, y) {
    const distance = Math.hypot(x - x0, y - y0);
    if (!distance) return;
    const steps = Math.ceil(distance / (cell * 1.4));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      push(
        x0 + (x - x0) * t,
        y0 + (y - y0) * t,
        cell * 3.1,
        (0.275 * distance) / (cell * steps),
      );
    }
  }

  function clear() {
    heightMap.fill(0);
    velocity.fill(0);
    remaining = elapsed = 0;
  }

  function advance(dt) {
    if (remaining <= 0) return;
    remaining -= dt;
    if (remaining <= 0) {
      clear();
      return;
    }
    elapsed += dt;
    const h = heightMap;
    while (elapsed >= STEP) {
      elapsed -= STEP;
      // Nine-point Laplacian keeps the wave speed similar along diagonals.
      for (let y = 1; y < rows - 1; y++) {
        for (let i = y * cols + 1; i < (y + 1) * cols - 1; i++) {
          const sides = h[i - 1] + h[i + 1] + h[i - cols] + h[i + cols];
          const corners =
            h[i - cols - 1] +
            h[i - cols + 1] +
            h[i + cols - 1] +
            h[i + cols + 1];
          velocity[i] =
            (velocity[i] + speed[i] * (4 * sides + corners - 20 * h[i])) *
            damping[i];
        }
      }
      for (let i = 0; i < size; i++) h[i] += velocity[i];
    }
  }
  return {
    heightMap,
    cols,
    rows,
    cell,
    setCover,
    disturb,
    trail,
    advance,
    clear,
    get active() {
      return remaining > 0;
    },
  };
}

// Bend the actual pond and koi pixels using the local normal of the surface.
// Keep the DOM above the canvas so control hit areas and labels never move.
export function createRefraction(ctx, water, scale) {
  const { heightMap: h, cols, rows, cell } = water;
  const sx = new Float32Array(h.length),
    sy = new Float32Array(h.length);
  const spacing = cell * scale;
  const maxShift = scale * 16;
  let source = new Uint8ClampedArray(0);
  return function render() {
    const { width, height } = ctx.canvas;
    let left = cols,
      right = 0,
      top = rows,
      bottom = 0;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const i = y * cols + x;
        const dx = h[i + 1] - h[i - 1],
          dy = h[i + cols] - h[i - cols];
        sx[i] = dx;
        sy[i] = dy;
        if (Math.abs(dx) + Math.abs(dy) < 0.006) continue;
        left = Math.min(x, left);
        right = Math.max(x, right);
        top = Math.min(y, top);
        bottom = Math.max(y, bottom);
      }
    }
    if (right < left) return;
    // Limit readback to the moving water and a margin for refracted rays.
    const x0 = Math.max(0, Math.floor((left - 3) * spacing - maxShift));
    const y0 = Math.max(0, Math.floor((top - 3) * spacing - maxShift));
    const w = Math.min(width, Math.ceil((right - 1) * spacing + maxShift)) - x0;
    const heightPx =
      Math.min(height, Math.ceil((bottom - 1) * spacing + maxShift)) - y0;
    const image = ctx.getImageData(x0, y0, w, heightPx);
    const pixels = image.data;
    if (source.length < pixels.length)
      source = new Uint8ClampedArray(width * height * 4);
    source.set(pixels);
    const inv = 1 / spacing;
    for (let y = 0; y < heightPx; y++) {
      const v = (y + y0) * inv + 2,
        row = Math.floor(v),
        ty = v - row;
      for (let x = 0; x < w; x++) {
        const u = (x + x0) * inv + 2,
          col = Math.floor(u),
          tx = u - col;
        const i = row * cols + col;
        const a = (1 - tx) * (1 - ty),
          b = tx * (1 - ty),
          c = (1 - tx) * ty,
          d = tx * ty;
        const dx =
          a * sx[i] + b * sx[i + 1] + c * sx[i + cols] + d * sx[i + cols + 1];
        const dy =
          a * sy[i] + b * sy[i + 1] + c * sy[i + cols] + d * sy[i + cols + 1];
        const slope = dx * dx + dy * dy;
        if (slope < 0.00001) continue;
        const tilt = 1 / Math.sqrt(1 + slope);
        const rx = Math.min(w - 1.001, Math.max(0, x + dx * tilt * maxShift));
        const ry = Math.min(
          heightPx - 1.001,
          Math.max(0, y + dy * tilt * maxShift),
        );
        const ix = Math.floor(rx),
          iy = Math.floor(ry);
        const fx = rx - ix,
          fy = ry - iy,
          src = (iy * w + ix) * 4;
        // The sloping face catches skylight. Only facets oriented toward
        // the sun create a strong specular highlight.
        const facing = (dx * 0.68 + dy * 0.73) * tilt;
        const sun = Math.max(0, 0.922 * tilt + 0.387 * facing);
        const s2 = sun * sun,
          s8 = s2 * s2 * s2 * s2;
        const s32 = s8 * s8 * s8 * s8;
        const glint = 115 * (s32 * s32 - 0.0055) + 72 * (1 - tilt);
        const gain = 1 + facing * 0.84;
        const dest = (y * w + x) * 4;
        for (let k = 0; k < 3; k++) {
          const j = src + k;
          const upper = source[j] * (1 - fx) + source[j + 4] * fx;
          const lower =
            source[j + w * 4] * (1 - fx) + source[j + w * 4 + 4] * fx;
          pixels[dest + k] = (upper * (1 - fy) + lower * fy) * gain + glint;
        }
      }
    }
    ctx.putImageData(image, x0, y0);
  };
}
