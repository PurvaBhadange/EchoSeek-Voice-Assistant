// Use the same rock positions as the foreground artwork, including when
// the camera is travelling or the phone is rotated.
export function reefSize(width, height, mobile) {
  const space = mobile
    ? Math.min(width * 0.29, Math.max(0, (width - 180) / 2))
    : width * 0.158;
  return Math.min(space, height * 0.34);
}
const { sin, cos, PI } = Math;
const smooth = (x) => {
  const v = Math.min(1, Math.max(0, x));
  return v * v * (3 - 2 * v);
};

export function graze(c, swim, f, width, bottom, reef, length, dt) {
  const side = f.dir;
  const left = side === 1;
  const x = left ? reef * 0.38 : width - reef * 0.39;
  const y = bottom - reef * (left ? 0.516 : 0.52);
  const rest = left ? 3.3 : 2.8,
    lap = left ? 10.6 : 12.7;
  f.time =
    ((f.time ?? lap + rest - (left ? 1.8 : 5.2)) + dt * (1 + f.boost * 2)) %
    (lap + rest);
  const travel = Math.max(0, f.time - rest);
  const angle = (travel * 2 * PI) / lap;
  const distance = Math.min(travel, lap - travel);
  const settle = (1 - smooth(distance / 1.55)) * (1 - smooth(f.boost * 4));
  // The fish brakes before contact. Two or three short suction pulses
  // interrupt the hover before a climbing turn back into open water.
  const beats = left ? [0.55, 1.38, 2.66] : [0.68, 1.94];
  let bite = 0;
  for (const at of beats) {
    const elapsed = f.time - at;
    bite += Math.exp(-((elapsed / 0.16) ** 2)) * settle;
    // Loose morsels on the growth lift towards the lips just before contact.
    const until = elapsed > 1 ? lap + rest - elapsed : -elapsed;
    if (until > 0 && until < 3.5) {
      const pull = smooth(1 - until / 0.26) * settle;
      const spread = (at - 1.3) * 0.027 * length;
      c.save();
      c.globalAlpha = smooth(3.5 - until);
      c.fillStyle = "#aa9a48";
      c.beginPath();
      c.ellipse(
        x + spread * (1 - pull),
        y - 1.4 - pull * length * 0.013,
        Math.max(1.8, length * 0.013),
        1.65,
        at,
        0,
        2 * PI,
      );
      c.fill();
      c.restore();
    }
    if (elapsed < 0 || elapsed > 1 || f.boost > 0.22) continue;
    c.save();
    c.fillStyle = "#dab87c";
    for (let i = 0; i < 9; i++) {
      c.globalAlpha = (1 - elapsed) * 0.62;
      c.beginPath();
      c.arc(
        x + length * 0.13 * sin(i * 5.4) * elapsed,
        y - length * (0.03 + 0.014 * i) * elapsed ** 0.65,
        0.55 + (i % 3) * 0.34,
        0,
        2 * PI,
      );
      c.fill();
    }
    c.restore();
  }
  f.bite = bite;
  f.beat += dt * (5.6 - 3.3 * settle + 7 * f.boost);
  const yaw = (left ? PI : 0) - side * angle;
  const pitch = -0.52 * settle - 0.13 * bite + 0.24 * sin(angle);
  const rise = 0.59 * (1 - cos(angle));
  const px = x - side * length * (0.43 * sin(angle) - 0.29);
  const py = y - length * (0.22 + rise + 0.46 * f.boost);
  f.contact = { x, y: y - 0.052 * length * (1 - bite), weight: settle };
  swim(c, f, px, py, length, yaw, side * 0.013 * (1 - settle), pitch);
}
