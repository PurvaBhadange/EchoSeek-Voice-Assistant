// Side view below the waterline. Local units run from the lips at 0 to
// the caudal fin at 100. Bake the pigmented scales once per variety.
const tau = Math.PI * 2;
const { sin, cos } = Math;

function gradient(c, y0, y1, stops) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}

function oval(c, x, y, w, h, color) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, tau);
  c.fillStyle = color;
  c.fill();
}
function skin(gold) {
  const map = document.createElement("canvas");
  map.width = 640;
  map.height = 240;
  const c = map.getContext("2d");
  c.scale(8, 8);
  c.translate(0, 15);
  const body = new Path2D(
    "M0 2 Q.2 .7 1.6 .2 C8 -8 18 -11.8 31 -11.8 C46 -12 59 -4 76 -3.1 L76 3 C56 3 50 10 28 10.4 Q10 10 2 4.9 L.8 4 L1.2 3 Z",
  );
  c.clip(body);
  c.fillStyle = gold ? "#f7a022" : "#fff5de";
  c.fillRect(0, -14, 80, 28);
  if (!gold) {
    for (const [x, y, r] of [
      [11, -6, 7],
      [25, -6, 6],
      [32, -6, 8],
      [38, -1, 4],
      [46, -8, 5],
      [54, -5, 4],
      [63, -6, 6],
      [72, -2, 2],
    ]) {
      c.beginPath();
      for (let a = 0; a < tau; a += 0.14) {
        const k = r * (1 + 0.08 * cos(a * 9 + x) + 0.14 * sin(4 * a + y));
        c.lineTo(x + k * cos(a), y + k * sin(a));
      }
      c.fillStyle = "#f44317";
      c.fill();
    }
  }
  // Rows wrap around the flank and compress towards its upper edge.
  for (let j = -7; j <= 7; j++) {
    const y = 10.6 * sin(j * 0.2);
    for (let i = 0; i < 23; i++) {
      const x = 20 + 2.55 * i + (j % 2) * 1.27;
      c.save();
      c.translate(x, y);
      c.scale(1, cos(j * 0.2));
      c.beginPath();
      c.arc(0, 0, 1.53, -1.25, 1.25);
      c.lineWidth = 0.21;
      c.strokeStyle = "#713c1954";
      c.stroke();
      c.beginPath();
      c.arc(-0.14, 0.05, 1.42, -1.27, -0.12);
      c.strokeStyle = "#fffce0a9";
      c.stroke();
      oval(
        c,
        0.32,
        -0.4,
        0.83,
        0.68,
        "rgba(255,244,182," + (0.14 + 0.11 * sin(i * 23 + j * 19)) + ")",
      );
      c.restore();
    }
  }
  c.fillStyle = gradient(c, -12, 11, [
    [0, "#fff5b3"],
    [0.07, "#fff39e9c"],
    [0.27, "#fffadd15"],
    [0.51, "#76391138"],
    [0.81, "#042632c8"],
    [1, "#10444b88"],
  ]);
  c.fillRect(0, -13, 80, 26);
  c.lineWidth = 0.55;
  c.strokeStyle = "#ffebaa";
  c.stroke(body);
  c.beginPath();
  c.moveTo(16, -6);
  c.bezierCurveTo(22, -0.1, 19, 6, 13, 7);
  c.strokeStyle = "#623724ab";
  c.stroke();
  c.beginPath();
  c.moveTo(0, 2.5);
  c.quadraticCurveTo(2, 2.9, 4.5, 3.8);
  c.stroke();
  oval(c, 9, -1.2, 2.45, 2.25, "#64381f");
  oval(c, 9, -1.3, 2.12, 1.95, "#fbc772");
  oval(c, 8.7, -1.3, 1.62, 1.63, "#0a1720");
  oval(c, 8.3, -2, 0.48, 0.44, "#ffffee");
  oval(c, 4, 0.15, 0.45, 0.32, "#712f1f");
  return map;
}

// Fins are fans of flexible rays. The web between them follows their tips.
function fan(c, gold, rootX, rootY, width, height, swept, fork = 0) {
  const points = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20,
      v = t * 2 - 1;
    const length = 1 - 0.19 * v * v - fork * Math.exp(-v * v * 5);
    points.push([rootX + width * length + v * swept, rootY + height * v]);
  }
  c.save();
  c.beginPath();
  c.moveTo(rootX - 3, rootY);
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
  c.fillStyle = gradient(c, rootY - height, rootY + height, [
    [0, "#fff9cd"],
    [0.45, gold ? "#f6b23499" : "#ffdcb592"],
    [1, gold ? "#ce7d1cb5" : "#f3d1ae8c"],
  ]);
  c.fill();
  c.lineWidth = 0.23;
  c.strokeStyle = "#ffe9acaa";
  c.stroke();
  for (const [x, y] of points) {
    c.beginPath();
    c.moveTo(rootX, rootY);
    c.quadraticCurveTo(rootX + width * 0.42, rootY + (y - rootY) * 0.26, x, y);
    c.stroke();
  }
  c.restore();
}

export function makeSwimmers() {
  const skins = [skin(false), skin(true)];
  return (c, x, y, length, heading, phase, gold, turn) => {
    c.save();
    c.translate(x, y);
    c.rotate(heading);
    c.scale(length / 100, length / 100);
    c.translate(-40, 0);
    // Lift and foreshortening of the tail follow the lateral body wave.
    const wave = sin(phase - 3.8),
      lift = wave * 2 + turn * 3;
    c.save();
    c.translate(74, lift);
    c.rotate(0.15 * sin(phase - 4.6) + turn * 0.24);
    fan(c, gold, 0, 0, 29 - 5 * wave * wave, 11 + sin(phase) * 0.7, -1.3, 0.42);
    c.restore();
    c.save();
    c.translate(27, -9);
    c.rotate(-0.16);
    fan(c, gold, 0, 0, 16, 5, 11);
    c.restore();
    c.save();
    c.translate(47, 7);
    c.rotate(0.42);
    fan(c, gold, 0, 0, 13, 2.6, -1.3);
    c.restore();
    const map = skins[Number(gold)];
    // The skull and operculum stay rigid, the tail stock flexes progressively.
    c.drawImage(map, 0, 0, 256, 240, 0, -15, 32.1, 30);
    for (let j = 32; j < 76; j++) {
      const t = (j - 32) / 43;
      const offset = t * t * (sin(phase - 1.8 - 2 * t) * 2 + turn * 3);
      c.drawImage(map, j * 8, 0, 9, 240, j, -15 + offset, 1.16, 30);
    }
    c.save();
    // A travelling highlight follows the roll of the shoulder.
    c.translate(32 + 10 * sin(phase * 0.34), -7 + turn * 2);
    c.rotate(0.13);
    c.scale(1, 0.32);
    const sheen = c.createRadialGradient(0, 0, 0, 0, 0, 11);
    sheen.addColorStop(0, "#fffac788");
    sheen.addColorStop(1, "#ffffce00");
    oval(c, 0, 0, 11, 11, sheen);
    c.restore();
    c.save();
    c.translate(20, 3.5);
    c.rotate(0.56 + 0.18 * sin(phase * 0.72));
    fan(c, gold, 0, 0, 16, 4.3, -2);
    c.restore();
    c.beginPath();
    c.moveTo(2, 3.5);
    c.quadraticCurveTo(2, 6, 6, 6.8 + sin(phase) * 0.36);
    c.lineWidth = 0.26;
    c.strokeStyle = "#ffd4a9";
    c.stroke();
    c.restore();
  };
}
