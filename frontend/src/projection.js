// A small depth buffer for one koi. Only the area occupied by the model is
// rasterized, including in browsers with hardware acceleration disabled.
export function projection() {
  const buffer = document.createElement("canvas");
  const size = 608;
  buffer.width = buffer.height = size;
  const g = buffer.getContext("2d");
  const frame = g.createImageData(size, size);
  const pixels = frame.data;
  const depths = new Float32Array(size * size);
  const stride = 6,
    vertices = new Float32Array(stride * 4096);
  let count, scale, skin, w, h;
  function begin(length, map) {
    scale = Math.min(4.6, Math.ceil(length * 1.22) / 100);
    w = Math.min(size, Math.ceil(scale * 134));
    h = Math.min(size, Math.ceil(scale * 120));
    count = 0;
    skin = map;
    depths.fill(-Infinity, 0, size * h);
    pixels.fill(0, 0, 4 * size * h);
  }
  function vertex(x, y, z, u, v, light) {
    const i = count;
    vertices[count++] = w * 0.5 + scale * x;
    vertices[count++] = h * 0.5 - scale * y;
    vertices[count++] = z;
    vertices[count++] = u;
    vertices[count++] = v;
    vertices[count++] = light;
    return i;
  }
  // Orthographic projection. Interpolate UV and incident light across each
  // triangle and keep only its nearest fragment at each pixel.
  function triangle(a, b, d, color) {
    const p = vertices;
    const ax = p[a],
      ay = p[a + 1],
      bx = p[b],
      by = p[b + 1],
      dx = p[d],
      dy = p[d + 1];
    const area = (bx - ax) * (dy - ay) - (dx - ax) * (by - ay);
    if (Math.abs(area) < 0.001) return;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, dx)));
    const x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, dx)));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, dy)));
    const y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, dy)));
    const db = (dy - ay) / area,
      dd = (ay - by) / area;
    for (let y = y0; y <= y1; y++) {
      let j = (x0 - ax) * db - ((y - ay) * (dx - ax)) / area;
      let k = (x0 - ax) * dd + ((y - ay) * (bx - ax)) / area;
      for (let x = x0; x <= x1; x++, j += db, k += dd) {
        const i = 1 - j - k;
        if (i < -0.0001 || j < -0.0001 || k < -0.0001) continue;
        const at = y * size + x,
          z = p[a + 2] * i + p[b + 2] * j + p[d + 2] * k;
        if (z <= depths[at]) continue;
        depths[at] = z;
        const light = p[a + 5] * i + p[b + 5] * j + p[d + 5] * k;
        let r, g, bv;
        if (color !== undefined) {
          r = color >> 16;
          g = (color >> 8) & 255;
          bv = color & 255;
        } else {
          const u = (p[a + 3] * i + p[b + 3] * j + p[d + 3] * k) | 0;
          const v = (p[a + 4] * i + p[b + 4] * j + p[d + 4] * k) | 0;
          const uv = (u + 512 * v) * 4;
          r = skin[uv];
          g = skin[uv + 1];
          bv = skin[uv + 2];
        }
        const spec = Math.max(0, light - 1.08) * 132;
        const q = 4 * at;
        pixels[q] = r * light + spec;
        pixels[q + 1] = g * light + spec + 5;
        pixels[q + 2] = bv * light + spec + 10;
        pixels[q + 3] = 255;
      }
    }
  }
  function quad(a, b, c, d, color) {
    triangle(a, b, c, color);
    triangle(a, c, d, color);
  }
  function draw(c, x, y, length) {
    g.putImageData(frame, 0, 0, 0, 0, w, h);
    const s = length / (100 * scale);
    c.drawImage(
      buffer,
      0,
      0,
      w,
      h,
      x - (w * s) / 2,
      y - (h * s) / 2,
      w * s,
      h * s,
    );
  }
  return { begin, vertex, quad, draw };
}
