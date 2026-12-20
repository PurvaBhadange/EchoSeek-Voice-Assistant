import { projection } from "./projection";
import { scales } from "./scales";

const { sin, cos, PI } = Math;
export const elevation = 0.61;
const up = cos(elevation),
  down = sin(elevation);
// Distance from snout, half-width, half-height, vertical centre.
const sections = [
  [0, 0.8, 0.55, -3],
  [0.8, 2.6, 2.1, -2.7],
  [2, 3.9, 3.8, -2.2],
  [5, 5.5, 5.7, -1.5],
  [9, 7.2, 7.3, -0.65],
  [14, 8.4, 8.6, -0.2],
  [20, 9.35, 9.6, 0],
  [29, 9.7, 10.3, 0.25],
  [37, 9, 9.9, 0.3],
  [47, 7.1, 8.4, 0.28],
  [58, 4.5, 5.7, 0.12],
  [68, 2.3, 3.45, 0],
  [75, 1.3, 3.2, 0],
  [76, 0.2, 2.6, 0],
];

export function makeSwimmers() {
  const model = projection();
  const bones = Array.from({ length: 110 }, () => ({}));
  const ring = new Int32Array(33),
    prev = new Int32Array(33);
  // Map coordinates in each vertebra's local frame to the viewer's frame.
  function point(s, side, y, uv, v, light) {
    const b = bones[s];
    const x = b.x - side * b.sin;
    const z = b.z + side * b.cos;
    const h = b.h + y;
    return model.vertex(x, h * up - z * down, h * down + z * up, uv, v, light);
  }
  function grid(rows, cols, sample, color) {
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        ring[j] = sample(i / rows, j / cols, i, j);
        if (i && j)
          model.quad(
            prev[j - 1],
            prev[j],
            ring[j],
            ring[j - 1],
            typeof color === "function" ? color(i, j) : color,
          );
      }
      prev.set(ring);
    }
  }
  function dot(s, side, y, r, color) {
    // Bulging eyes sit on the head, with the iris on the outer surface.
    grid(
      6,
      10,
      (u, v) => {
        const a = PI * 2 * v,
          b = PI * (u - 0.5);
        const joint = bones[s];
        const dx = r * cos(b) * cos(a),
          dz = r * cos(b) * sin(a),
          dy = r * sin(b);
        const z = joint.z + side * joint.cos + dx * joint.sin + dz * joint.cos;
        const h = joint.h + y + dy;
        return model.vertex(
          joint.x - side * joint.sin + dx * joint.cos - dz * joint.sin,
          h * up - z * down,
          h * down + z * up,
          0,
          0,
          0.9 + 0.2 * sin(b),
        );
      },
      color,
    );
  }
  return (c, f, x, y, length, yaw, bend, pitch) => {
    const { beat, coat, fin, girth } = f;
    model.begin(length, scales(coat));
    const rays = coat === "ogon" || coat === "beni" ? 0xffb440 : 0xffe9bc;
    const stripe = coat === "showa" || coat === "shiro";
    // Integrate unit-length links out from the shoulder. The head leads a
    // turn and a lateral travelling wave gains amplitude towards the tail.
    for (let s = 0; s < bones.length; s++) {
      const t = s / 100;
      const flex = Math.max(0, (s - 15) / 85);
      const a =
        yaw +
        bend * (s - 32) +
        (0.042 + 0.74 * flex * flex) * sin(beat - 7.3 * t);
      const b = bones[s];
      b.cos = cos(a);
      b.sin = sin(a);
      b.h = (34 - s) * pitch + 0.65 * sin(beat * 0.54 - 4 * t) * t;
    }
    bones[34].x = bones[34].z = 0;
    for (const dir of [-1, 1]) {
      for (let s = 34 + dir; s >= 0 && s < bones.length; s += dir) {
        const b = bones[s],
          p = bones[s - dir];
        b.x = p.x - dir * (p.cos + b.cos) * 0.5;
        b.z = p.z - dir * (p.sin + b.sin) * 0.5;
      }
    }
    let part = 0;
    const large = length > 170;
    grid(large ? 48 : 28, large ? 32 : 18, (u, v) => {
      const s = Math.round(76 * u);
      while (sections[part + 1][0] < s) part++;
      const [l, w, h, m] = sections[part],
        [end, w1, h1, m1] = sections[part + 1];
      const t = (s - l) / (end - l);
      const a = (v - 0.5) * 2 * PI;
      const width = (w + t * (w1 - w)) * girth;
      const normal = sin(a),
        ny = cos(a);
      const side = width * normal;
      const arch =
        coat === "asagi"
          ? 1.14
          : coat === "shiro" || coat === "beni"
            ? 0.88
            : 1;
      const height =
        m +
        t * (m1 - m) +
        (h + t * (h1 - h)) *
          ny *
          girth *
          (1 + (arch - 1) * sin((Math.PI * s) / 76));
      const bone = bones[s];
      const nx = -bone.sin * normal,
        nz = bone.cos * normal;
      const spec = Math.max(0, 0.85 * ny + 0.45 * nz + 0.27 * nx) ** 14;
      const shimmer =
        0.075 * sin(s * 0.37 + normal * 2 - beat * 0.42) * Math.max(0, ny);
      const light =
        0.615 + 0.37 * ny + 0.11 * nz + 0.1 * nx + 0.27 * spec + shimmer;
      return point(s, side, height, u * 511, v * 255, light);
    });
    // The trailing edge of each fan lags the leading ray.
    const fanLength = fin * (1 + 0.045 * sin(beat - 4));
    grid(
      12,
      24,
      (u, v, i, j) => {
        const a = 2 * v - 1;
        const fork = coat === "ogon" ? 9 : coat === "asagi" ? 3 : 6;
        const span = 21 + 5 * a * a - fork * Math.exp(-a * a * 12);
        const s = 73 + Math.round(u * span * fanLength);
        const side = 2.5 * u * sin(beat - 6 + a) + a * 3 * u;
        const h = a * (2.9 + u * fin * 10.5) + u * 1.1 * sin(beat - 5);
        const shade = 0.8 + 0.15 * (j % 2) + 0.1 * u + 0.08 * a;
        return point(
          s,
          side,
          h,
          0,
          0,
          shade *
            (stripe && u > 0.18 && u < 0.52 && Math.abs(a) > 0.4 ? 0.5 : 1),
        );
      },
      (i, j) =>
        stripe && i < 6 && j > 4 && j < 20
          ? 0x31575a
          : coat === "showa" && i < 9 && (j < 7 || j > 16)
            ? 0xff6628
            : rays,
    );
    grid(
      4,
      22,
      (u, v, i, j) => {
        const s = Math.round(30 + 27 * v + 5 * u);
        const h =
          10.6 * girth -
          (s - 30) * 0.16 +
          u * (6 * Math.sin((0.13 + 0.87 * v) * PI) * (1.45 - v)) -
          0.8;
        return point(
          s,
          u * sin(beat * 0.7 - v),
          h,
          0,
          0,
          0.78 + 0.14 * (j % 2) + 0.12 * u,
        );
      },
      rays,
    );
    for (const d of [-1, 1]) {
      for (const pelvic of [false, true]) {
        const base = pelvic ? 45 : 18;
        const reach = (pelvic ? 8 : 14) * fin;
        const sweep =
          0.59 + 0.2 * sin(beat * 0.53 + d * 0.6) + (pelvic ? 0.2 : 0);
        grid(
          5,
          18,
          (u, v, i, j) => {
            const a = sweep + (v - 0.5) * 1.06;
            const r = reach * (1 - 0.74 * (v - 0.47) ** 2);
            const s = base + Math.round(u * r * sin(a) + v * 3);
            const z = (pelvic ? 4.4 : 7.4) * girth + u * r * cos(a);
            const h =
              (pelvic ? -6 : -3.7) * girth -
              u * (2.6 + v * 2.2 + 1.8 * sin(beat * 0.53 - u + d * 0.6));
            return point(
              s,
              z * d,
              h,
              0,
              0,
              (0.73 + 0.12 * (j % 2) + 0.16 * u) *
                (stripe && u < 0.55 && v > 0.2 ? 0.54 : 1),
            );
          },
          (i, j) =>
            coat === "showa" && i < 4 && j > 4 && j < 13
              ? 0x297579
              : coat === "kohaku" && i < 3
                ? 0xef5821
                : rays,
        );
      }
      dot(8, d * 6.5 * girth, 1.06, 1.93, 0xffd589);
      dot(8, d * (6.5 * girth + 0.63), 1.12, 1.56, 0x412e19);
      dot(8, d * (6.5 * girth + 1.05), 1.18, 1.21, 0x03101a);
      if (large) {
        dot(8, d * (6.5 * girth + 2.02), 1.72, 0.43, 0xfffdf4);
        grid(
          7,
          1,
          (u, v) =>
            point(
              Math.round(1 + u * 6),
              d * (2.9 + 5.5 * u + 1.1 * u * sin(beat - u * 3)),
              -3.6 - 5.1 * u + 0.5 * v,
              0,
              0,
              0.94,
            ),
          0xffd597,
        );
      }
    }
    const gape = (f.bite || 0) * 1.8 + 0.66 + 0.35 * sin(beat * 0.88);
    grid(
      3,
      16,
      (u, v) => {
        const a = v * PI * 2;
        return point(0, u * 2.6 * cos(a), -3 + u * gape * sin(a), 0, 0, 0.75);
      },
      0x592e20,
    );
    if (f.contact) {
      // Pin the lips, not the body centre, while fins and tail keep moving.
      const nose = bones[0],
        target = f.contact;
      const dx = (nose.x * length) / 100;
      const dy = ((nose.z * down - (nose.h - 3) * up) * length) / 100;
      x += (target.x - x - dx) * target.weight;
      y += (target.y - y - dy) * target.weight;
      f.headX = x + dx;
      f.headY = y + dy;
    }
    model.draw(c, x, y, length);
  };
}
