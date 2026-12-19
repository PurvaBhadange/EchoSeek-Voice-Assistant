// Top-down koi. Coordinates run from the nose (0) to the forked tail (100).
// Body markings follow the same spine as the fins and scales.
const TAU = Math.PI * 2;
const red = "#f24413",
  amber = "#ffac20",
  ink = "#192a36";
const patterns = [
  [
    "#fff7df",
    [9, 0, 7, red],
    [25, -5, 10, red],
    [39, 4, 10, red],
    [60, -2, 7, red],
    [70, 2, 3, red],
  ],
  [
    "#ffba26",
    [12, 0, 6, "#ffd351"],
    [33, 1, 10, amber],
    [58, -1, 6, "#f78e0d"],
  ],
  [
    "#fff6dc",
    [11, -2, 7, red],
    [21, 6, 5, ink],
    [31, -5, 10, ink],
    [37, 3, 7, red],
    [48, 6, 5, ink],
    [55, -4, 8, red],
    [67, 1, 4, ink],
  ],
  [
    "#ff5c1f",
    [22, -6, 8, "#fff2cd"],
    [39, 4, 8, "#fff2cd"],
    [57, -3, 6, "#fff2cd"],
  ],
  ["#fff9eb", [13, 0, 6, "#fc3314"]],
  [
    "#fff9ec",
    [6, 0, 5, red],
    [15, 5, 8, red],
    [22, -4, 5, ink],
    [34, 6, 9, ink],
    [44, -2, 10, red],
    [64, 2, 6, red],
  ],
];
function ellipse(c, x, y, rx, ry, fill) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fillStyle = fill;
  c.fill();
}

export function drawKoi(c, fish) {
  const { x, y, heading, length, phase, turn, pattern, boost } = fish;
  const [base, ...spots] = patterns[pattern];
  const gold = pattern === 1;
  // A travelling muscle wave grows in amplitude towards the tail. The
  // bend from steering lags the head, so a turn passes down the spine.
  const bend = (u) => {
    const d = Math.max(0, (u - 14) / 86);
    return d * d * ((13 + boost * 8) * Math.sin(phase - d * 5.2) - turn * 24);
  };
  c.save();
  c.translate(x, y);
  c.rotate(heading + Math.PI);
  c.scale(length / 100, length / 100);
  c.translate(-34, 0);
  const body = new Path2D();
  body.moveTo(0, 0);
  for (const side of [-1, 1]) {
    if (side === -1) {
      body.bezierCurveTo(0, -7, 13, -11, 25, bend(25) - 11);
      body.bezierCurveTo(43, bend(43) - 11, 57, bend(57) - 5, 69, bend(69) - 3);
      body.lineTo(77, bend(77) - 2);
    } else {
      body.lineTo(77, bend(77) + 2);
      body.bezierCurveTo(
        59,
        bend(59) + 3,
        51,
        bend(51) + 10,
        25,
        bend(25) + 11,
      );
      body.bezierCurveTo(13, 11, 0, 7, 0, 0);
    }
  }
  body.closePath();
  // Submerged shadow offset from the sun rather than the direction of travel.
  c.save();
  c.rotate(-heading - Math.PI);
  c.translate(4, 8);
  c.rotate(heading + Math.PI);
  c.fillStyle = "#0018276b";
  c.fill(body);
  c.restore();

  // Paired pectoral and pelvic fins, translucent with fine rays.
  for (const side of [-1, 1]) {
    for (const [at, size] of [
      [21, 1],
      [49, 0.6],
    ]) {
      c.save();
      c.translate(at, bend(at) + side * size * 8);
      c.scale(size, side * size);
      c.rotate(0.14 * Math.sin(phase + side));
      c.beginPath();
      c.moveTo(-2, 0);
      c.bezierCurveTo(1, 7, 10, 13, 17, 10);
      c.quadraticCurveTo(14, 4, 12, 0);
      c.closePath();
      c.fillStyle = gold ? "#ffd066b0" : "#fff3d3a9";
      c.fill();
      c.strokeStyle = "#fffce689";
      c.lineWidth = 0.48;
      c.stroke();
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.moveTo(i + 1, 1);
        c.lineTo(7 + i * 2, 8.5 - i * 0.55);
        c.stroke();
      }
      c.restore();
    }
    const tip = bend(99) + side * 11;
    c.beginPath();
    c.moveTo(72, bend(72) - side);
    c.bezierCurveTo(81, bend(81) + side * 3, 91, bend(91) + side * 8, 100, tip);
    c.quadraticCurveTo(97, tip - side * 7, 87, bend(87));
    c.closePath();
    c.fillStyle = gold ? "#ffca53d6" : "#fff6d6be";
    c.fill();
    c.strokeStyle = "#fffbe2b5";
    c.lineWidth = 0.45;
    c.stroke();
    for (let i = 1; i < 6; i++) {
      c.beginPath();
      c.moveTo(75, bend(75));
      c.quadraticCurveTo(
        86,
        bend(86) + side * i,
        87 + i * 2,
        bend(87 + i * 2) + side * i * 1.65,
      );
      c.stroke();
    }
  }
  c.save();
  c.clip(body);
  c.fillStyle = base;
  c.fill(body);
  for (const [u, v, r, color] of spots) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = (i * TAU) / 26;
      const distance =
        r * (1 + 0.16 * Math.sin(5 * a + u) + 0.09 * Math.sin(9 * a + u));
      const sx = u + distance * Math.cos(a);
      c.lineTo(sx, bend(sx) + v + distance * Math.sin(a));
    }
    c.closePath();
    c.fill();
  }
  // Small overlapping arcs catch light on the back.
  c.lineWidth = 0.36;
  c.strokeStyle = "#fff6c969";
  c.beginPath();
  for (let row = -3; row <= 3; row++) {
    for (let i = 20 + Math.abs(row % 2) * 1.7; i < 73; i += 3.4) {
      const v = bend(i) + row * 2.7;
      c.moveTo(i, v - 1.45);
      c.quadraticCurveTo(i + 2.2, v, i, v + 1.45);
    }
  }
  c.stroke();
  const shade = c.createLinearGradient(0, -11, 0, 11);
  shade.addColorStop(0, "#073750a6");
  shade.addColorStop(0.25, "#ffffff14");
  shade.addColorStop(0.43, "#fff9c83b");
  shade.addColorStop(0.6, "#ffffff00");
  shade.addColorStop(1, "#00314bab");
  c.fillStyle = shade;
  c.fill(body);
  c.beginPath();
  c.moveTo(24, -1);
  for (let u = 24; u < 62; u += 2)
    c.lineTo(u, bend(u) - 2 * Math.sin(((u - 24) / 38) * Math.PI));
  for (let u = 62; u > 23; u -= 2) c.lineTo(u, bend(u) + 1);
  c.fillStyle = "#fffbdc73";
  c.fill();
  c.strokeStyle = "#8d633a38";
  c.stroke();
  c.restore();
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(19, side * 10);
    c.quadraticCurveTo(21, side * 7, 17, side * 4);
    c.strokeStyle = "#712a1f66";
    c.lineWidth = 0.64;
    c.stroke();
    ellipse(c, 9, side * 7.5, 1.85, 1.45, "#ffe5ac");
    ellipse(c, 8.7, side * 7.55, 1.35, 1.18, "#11212d");
    ellipse(c, 8.3, side * 7.35, 0.4, 0.37, "#fff");
  }
  ellipse(c, 5, -1.5, 2, 1, "#fffadd8a");
  c.restore();
}
