// The map wraps from belly to back to belly. Coordinates stay attached to
// the skin as each ring of the spine rotates through a turn.
const { sin, cos, PI } = Math;
const ivory = "#fff3d5",
  ink = "#173e44",
  red = "#ff4515",
  amber = "#ffaf20";
const coats = {
  showa: [
    ivory,
    [11, 0, 8, 19, red],
    [25, 0, 9, 28, ink],
    [37, -14, 11, 20, red],
    [40, 15, 10, 20, red],
    [49, 4, 7, 22, ink],
    [58, 0, 8, 28, red],
    [68, 0, 6, 18, ink],
  ],
  ogon: ["#ffce52", [29, 0, 49, 33, amber]],
  tancho: [ivory, [11, 0, 6, 14, "#f82710"]],
  shiro: [
    ivory,
    [10, 10, 6, 21, ink],
    [25, -9, 10, 30, ink],
    [39, 18, 8, 23, ink],
    [51, -6, 9, 31, ink],
    [66, 0, 6, 25, ink],
  ],
  kohaku: [
    ivory,
    [12, 0, 8, 21, red],
    [28, -6, 9, 28, red],
    [44, 5, 11, 26, red],
    [62, -4, 6, 23, red],
  ],
  asagi: [
    "#ffd6a3",
    [37, -30, 28, 10, red],
    [37, 30, 28, 10, red],
    [43, 0, 32, 24, "#547a90"],
  ],
  beni: [
    "#ff6022",
    [21, 0, 6, 14, ivory],
    [38, -14, 9, 19, ink],
    [51, 11, 7, 18, ink],
    [64, 0, 6, 24, ivory],
  ],
};
const skins = new Map();
export function scales(name) {
  if (skins.has(name)) return skins.get(name);
  const map = document.createElement("canvas");
  map.width = 512;
  map.height = 256;
  const c = map.getContext("2d");
  c.scale(512 / 76, 2.56);
  c.translate(0, 50);
  const [base, ...patches] = coats[name];
  c.fillStyle = base;
  c.fillRect(0, -50, 76, 100);
  patches.forEach(([x, y, a, b, color], i) => {
    c.beginPath();
    for (let j = 0; j < 100; j++) {
      const t = (2 * PI * j) / 100;
      const r =
        1 +
        0.09 * sin(5 * t + 3 * i) +
        0.07 * sin(11 * t + x) +
        0.04 * cos(23 * t + y);
      c.lineTo(x + a * r * cos(t), y + b * r * sin(t));
    }
    c.fillStyle = color;
    c.fill();
  });
  // Crescent highlights on staggered rows. Smaller scales at the peduncle.
  for (let row = -10; row <= 10; row++) {
    const y = row * 4.25;
    for (let col = 0; col < 27; col++) {
      const x = 19 + col * 2.35 - 0.008 * col * col + Math.abs(row % 2) * 1.1;
      const glint = 0.5 + 0.5 * sin(row * 791 + col * 81);
      c.save();
      c.translate(x, y);
      c.scale(1 - 0.012 * col, 2.1);
      c.beginPath();
      c.arc(0, 0, 1.6, -1.15, 1.15);
      c.strokeStyle = "rgba(40,21,10,0.32)";
      c.lineWidth = 0.24;
      c.stroke();
      c.beginPath();
      c.arc(-0.17, 0, 1.58, -1.08, 1);
      c.strokeStyle = "rgba(255,245,191," + (0.32 + 0.48 * glint) + ")";
      c.lineWidth = 0.22;
      c.stroke();
      c.fillStyle = "rgba(255,255,216," + (0.06 + 0.2 * glint) + ")";
      c.beginPath();
      c.ellipse(0.6, -0.46, 0.74, 0.46, -0.32, 0, 2 * PI);
      c.fill();
      c.restore();
    }
  }
  for (const d of [-1, 1]) {
    c.save();
    c.scale(1, d);
    c.beginPath();
    c.moveTo(15, 13);
    c.bezierCurveTo(21, 23, 16, 34, 10, 37);
    c.lineWidth = 0.5;
    c.strokeStyle = "#7f442b99";
    c.stroke();
    c.translate(-0.46, 0);
    c.strokeStyle = "#fff1cdcc";
    c.stroke();
    c.fillStyle = "#8e4b29";
    c.beginPath();
    c.ellipse(4, 15, 0.54, 1, 0, 0, 2 * PI);
    c.fill();
    c.restore();
  }
  const data = c.getImageData(0, 0, 512, 256).data;
  skins.set(name, data);
  return data;
}
