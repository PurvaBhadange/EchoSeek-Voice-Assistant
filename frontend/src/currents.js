import { graze, reefSize } from "./feeding";
import { elevation, makeSwimmers } from "./swimmers";
const { cos, sin } = Math;
const clamp = (x) => Math.min(1, Math.max(0, x));
export function makeSchool() {
  const swim = makeSwimmers();
  // Depth, centre, length, pattern, fin length, girth, direction, initial heading.
  const fish = [
    [1, 0.738, 0.435, 0.258, "showa", 1.08, 1.04, 1, 2.3],
    [1, 0.724, 0.762, 0.145, "ogon", 1.16, 0.87, -1, 0.37],
    [1.31, 0.89, 0.54, 0.097, "tancho", 0.92, 0.89, 1, 4],
    [1.54, 0.26, 0.57, 0.132, "shiro", 1.04, 0.86, -1, 3.4],
    [2, 0.25, 0.576, 0.246, "kohaku", 1.13, 0.94, -1, 0.21],
    [2, 0.242, 0.27, 0.147, "asagi", 0.96, 1.02, 1, 3.7],
    [2.43, 0.52, 0.6, 0.115, "beni", 0.88, 0.9, 1, 2.3],
    [2.79, 0.87, 0.6, 0.124, "tancho", 1.18, 0.92, -1, 2.4],
    [3, 0.086, 0.65, 0.135, "ogon", 1.16, 0.82, 1, 0.42],
    [3, 0.86, 0.72, 0.119, "shiro", 1, 1, -1, 3.23],
  ].map(([depth, x, y, size, coat, fin, girth, dir, phase], i) => ({
    depth,
    x,
    y,
    size,
    coat,
    fin,
    girth,
    dir,
    phase,
    beat: i * 2.18,
    boost: 0,
    rate: 0.37 + (i % 4) * 0.065,
    route: i * 1.71,
    altitude: 0,
    vertical: 0,
  }));
  let pointerX,
    pointerY,
    disturbance = 0;
  return {
    disturb(x, y) {
      pointerX = x;
      pointerY = y;
      disturbance = 1;
    },
    draw(c, width, height, mobile, camera, dt, bottom) {
      disturbance = Math.max(0, disturbance - dt * 2);
      for (const f of fish) {
        const { depth, x, y, size, dir } = f;
        const length =
          Math.min(width * (mobile ? 1.52 : 1), height * 1.82) * size;
        // A slowly shifting centre and radius keep successive passes distinct.
        f.route += dt * (0.13 + size * 0.22);
        const cx =
          width * (mobile ? 0.5 + (x - 0.5) * 0.57 : x) +
          length * 0.063 * sin(f.route);
        const span = 0.64 + 0.07 * cos(f.route);
        const reach = 0.48 + 0.055 * sin(f.route * 1.3);
        const phase = f.phase;
        const cy =
          height *
          ((mobile && depth <= 2 ? 0.305 + (y - 0.5) * 0.42 : y) +
            (depth - camera) * (1.02 + size * 0.49));
        const radius = length * (0.81 + 0.17 * sin(f.phase * 2));
        const px = cx + length * span * sin(phase);
        const pz = -length * reach * cos(phase);
        const py = cy + pz * sin(elevation) + f.altitude * length;
        const d = disturbance
          ? Math.hypot(pointerX - (f.headX ?? px), pointerY - (f.headY ?? py))
          : Infinity;
        const close =
          disturbance && d < length * 0.66 + 55
            ? disturbance * (1 - d / (length * 0.66 + 55))
            : 0;
        f.boost +=
          (close - f.boost) *
          (1 - Math.exp(-dt * (close > f.boost ? 11 : 1.7)));
        if (depth === 3) {
          if (bottom - height < length * 2 + height * 0.34) {
            graze(
              c,
              swim,
              f,
              width,
              bottom,
              reefSize(width, height, mobile),
              length,
              dt,
            );
          }
          continue;
        }
        // Burst forward and bank away from a hand. Never translate tail-first.
        const speed = f.rate * (1 + 0.26 * sin(f.beat * 0.32) + f.boost * 3.2);
        f.phase += dir * speed * dt;
        f.beat += dt * (3.9 + speed * 3.9 + f.boost * 4);
        f.vertical +=
          dt *
          ((close ? (py > pointerY ? 1 : -1) * close * 3.7 : 0) -
            f.altitude * 3.2 -
            f.vertical * 2.7);
        f.altitude += dt * f.vertical;
        if (Math.abs(py - height * 0.5) > height * 0.5 + length * 0.88)
          continue;
        const yaw = Math.atan2(
          reach * dir * sin(phase),
          span * dir * cos(phase),
        );
        const bend = (-dir * length) / (100 * radius);
        const pitch = 0.048 * cos(f.beat * 0.45) - 0.45 * f.vertical;
        const zoom = 1 + (pz / length) * 0.21;
        const textSide = mobile
          ? 1
          : clamp(Math.abs(px / width - 0.5) * 7.5 - 0.17);
        c.save();
        c.globalAlpha =
          (0.93 + (pz / length) * 0.11) *
          (size < 0.135 ? 0.81 : 1) *
          (0.24 + 0.76 * textSide);
        swim(c, f, px, py, length * zoom, yaw, bend, pitch);
        c.restore();
      }
    },
  };
}
