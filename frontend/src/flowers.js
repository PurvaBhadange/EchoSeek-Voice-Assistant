// Flower and leaf contours in the original artwork's pixel coordinates. Keep both the
// hit test and the wave grid tied to the same image as the pond is resized.
const wide = {
  src: "/pond.webp",
  waterX: [580, 1190],
  // Anchors follow the petal contours in order. Leave the two distant
  // flowers alone and grow the foreground blooms inward from the banks.
  bloomAnchors: [[200, 102], null, null, [113, 835], [1630, 832]],
  waterY: [315, 525],
  width: 1672,
  height: 941,
  // Follow the clefts in the pads so the visible water stays interactive.
  leaves: `
    M0 0 H73 Q62 35 0 20 Z
    M90 0 H283 Q290 15 264 34 Q283 45 259 61 Q211 92 153 71 Q106 58 90 0 Z
    M340 0 H495 Q519 46 473 72 Q419 101 360 62 Q374 36 414 26 L341 32 Z
    M491 0 H573 Q569 41 508 31 Z
    M0 54 C50 32 142 38 152 89 Q156 130 104 139 L56 108 Q69 137 66 154 L0 168 Z
    M0 165 C75 137 164 165 169 219 C176 279 78 333 0 300 Z
    M176 260 Q179 242 200 237 L229 262 L210 228 C292 215 308 285 241 299 Q170 304 176 260 Z

    M1420 0 H1574 L1556 25 L1499 2 Q1522 15 1532 40 Q1432 62 1420 0 Z
    M1599 0 H1672 V42 Q1588 49 1599 0 Z
    M1465 110 Q1468 70 1545 74 L1523 108 L1560 86 C1604 127 1550 157 1502 144 Q1465 136 1465 110 Z
    M1580 110 Q1580 88 1614 77 L1650 116 L1622 69 Q1649 65 1672 71 V163 Q1591 166 1580 110 Z
    M1588 190 Q1590 164 1642 163 L1629 191 L1648 169 Q1680 184 1660 207 C1636 229 1585 211 1588 190 Z

    M0 681 C45 617 182 638 165 710 L84 705 Q113 713 133 744 Q69 778 0 756 Z
    M161 735 C159 697 235 687 259 724 Q273 767 180 763 L211 734 L162 746 Z
    M0 783 Q40 784 70 814 L0 854 Q39 827 101 839 Q109 920 0 930 Z
    M151 865 C161 807 240 774 303 788 C383 804 415 872 350 912 L275 870 Q305 893 316 935 L301 941 H195 Q146 923 151 865 Z

    M1558 613 Q1568 538 1672 544 V680 L1653 680 L1659 619 L1618 667 Q1557 650 1558 613 Z
    M1388 749 C1390 682 1491 658 1556 717 L1555 748 L1483 748 L1540 791 C1489 829 1386 803 1388 749 Z
    M1618 718 Q1624 678 1672 678 V766 L1612 765 Z
    M1201 905 Q1208 834 1312 845 L1279 890 L1331 866 L1324 929 L1292 941 H1231 Q1200 932 1201 905 Z
    M1324 894 C1330 820 1419 793 1498 819 L1452 899 L1525 836 Q1590 872 1566 941 H1336 Z
    M1592 875 Q1594 827 1672 838 V924 Q1605 932 1592 875 Z
    M1594 933 Q1605 913 1647 926 L1672 941 H1594 Z`,
  petals: `
    M119 148 Q135 140 156 145 Q144 131 141 108 Q154 108 166 115 L165 86
    Q178 88 188 97 L192 91 L201 98 Q208 85 219 78 L231 97 L240 94 L243 104
    Q258 95 271 93 L268 117 L273 117 L263 138 Q282 132 302 136
    Q292 161 256 174 Q278 181 280 195 Q250 207 222 192 Q216 211 191 218
    L183 199 L163 202 L151 181 L164 176 Q136 172 119 148 Z
    M248 53 Q259 47 272 50 Q264 40 263 23 L283 28 L290 22 L295 24
    Q295 16 302 10 L312 21 L320 17 L325 26 L340 19 Q344 33 339 46
    L362 44 L346 64 L362 76 L328 84 L327 100 L293 88 L262 99 L270 76 Z
    M1527 50 L1548 52 L1545 25 L1559 32 L1565 24 L1571 29 Q1575 22 1582 18
    L1590 30 L1596 28 L1599 31 L1611 25 L1609 48 L1628 46 L1613 66
    L1626 75 L1592 82 L1582 98 L1564 82 L1541 85 L1546 72 Z
    M52 805 L72 800 Q67 788 66 768 L97 775 L96 760 L107 764 L118 740
    L137 758 L143 755 L147 759 L165 745 L172 765 L184 762 L182 782
    L213 777 Q208 800 187 819 Q205 819 219 831 Q205 849 165 848
    Q166 865 158 878 Q135 873 123 857 Q92 864 73 855 L86 836 Q63 825 52 805 Z
    M1472 775 Q1491 764 1519 773 L1506 742 L1509 715 L1540 728 L1549 710
    L1561 718 L1580 692 Q1593 705 1599 718 L1605 715 L1609 723 L1640 709
    L1644 736 L1639 757 Q1659 751 1672 754 L1672 777 L1643 797
    L1672 809 L1672 822 Q1652 832 1620 830 Q1627 852 1618 873
    L1572 844 Q1551 861 1517 859 Q1513 839 1526 822 L1495 822
    L1501 803 Q1482 796 1472 775 Z`,
};
const tall = {
  src: "/pond-tall.webp",
  waterX: [175, 755],
  waterY: [360, 1360],
  width: 941,
  height: 1672,
  leaves: `
    M0 181 C37 174 72 200 49 223 L19 211 L36 230 Q17 238 0 232 Z
    M59 216 C58 194 112 193 111 216 Q107 239 68 228 L85 216 L59 223 Z
    M97 242 C100 215 159 217 162 242 Q152 272 102 252 L128 242 Z
    M0 243 Q25 243 34 264 L3 263 L24 275 L0 281 Z
    M0 291 L32 289 L24 315 L47 291 Q73 320 47 337 Q26 349 0 340 Z

    M903 1491 Q903 1461 941 1464 V1510 Q912 1510 903 1491 Z
    M764 1548 C766 1516 816 1513 834 1530 L803 1548 L843 1540 C837 1576 768 1586 764 1548 Z
    M921 1537 Q935 1529 941 1530 V1557 Q918 1551 921 1537 Z
    M852 1597 Q853 1574 882 1566 L908 1596 L897 1560 Q918 1555 941 1563 V1626 Q874 1648 852 1597 Z`,
  petals: `
    M18 269 L38 266 L32 243 L47 248 L49 237 L58 242 L65 232 L74 242
    L81 239 L83 245 L94 242 L92 263 L111 262 L98 278 L107 288 L84 292
    L83 307 L59 296 L36 299 L41 285 Z
    M832 1521 L847 1522 L846 1495 L857 1499 L862 1494 L868 1499 L875 1487
    L884 1497 L895 1491 L898 1509 L913 1503 L910 1519 L922 1518
    L906 1535 L916 1543 L889 1549 L880 1560 L866 1559 L860 1548
    L839 1551 L844 1537 Z`,
};

// Each closed contour is a separate floating surface. A damped spring
// raises the touched edge, then settles when the pointer moves away.
function parts(paths, flower, layout) {
  const { art, extraX, extraY, scale } = layout;
  return paths.match(/M[^Z]+Z/g).map((d, index) => {
    // Each contour stays entirely on one bank, so its initial M identifies it.
    const [x, y] = d.slice(1).split(/\D+/, 2).map(Number);
    const anchor = flower && art.bloomAnchors?.[index];
    const growth = anchor ? 0.34 * scale : 0;
    const [ax, ay] = anchor || [0, 0];
    const size = scale + growth;
    const dx = (x >= art.waterX[1] ? extraX : 0) - growth * ax;
    const dy = (y >= art.waterY[1] ? extraY : 0) - growth * ay;
    const path = new Path2D(d);
    const projected = new Path2D();
    projected.addPath(path, { a: size, d: size, e: dx, f: dy });
    return {
      path,
      projected,
      dx,
      dy,
      size,
      flower,
      lift: 0,
      speed: 0,
      x: 0,
      y: 0,
    };
  });
}

// Only the open water between banks can stretch. Skip cuts along any
// axis where the original image already fits.
function bands(size, [start, end], scale, extra) {
  if (Math.abs(extra) < 0.001) return [[0, size, 0, size * scale]];
  return [
    [0, start, 0, start * scale],
    [start, end - start, start * scale, (end - start) * scale + extra],
    [end, size - end, end * scale + extra, (size - end) * scale],
  ];
}

export function pondLayout(width, height) {
  const art = width > height ? wide : tall;
  // On wide desktops keep the top lotus below the logo. Allow up to
  // 36px of bottom margin and 75px of open water to leave the frame.
  const scale =
    art === wide
      ? Math.min(width / art.width, height / (art.height - 36 - 75))
      : Math.min(width / 480, height / art.height);
  const extraX = width - art.width * scale;
  const extraY =
    Math.max(height - art.height * scale, 0) +
    Math.min(height - (art.height - 36) * scale, 0);
  const cols = bands(art.width, art.waterX, scale, extraX);
  const rows = bands(art.height, art.waterY, scale, extraY);
  const slices = rows.flatMap(([y, h, dy, dh]) =>
    cols.map(([x, w, dx, dw]) => [x, y, w, h, dx, dy, dw, dh]),
  );
  return { art, scale, extraX, extraY, slices };
}

export function lotusMask(width, height, water) {
  const layout = pondLayout(width, height);
  const { art, scale, slices } = layout;
  const cover = new Path2D();
  const surfaces = [
    ...parts(art.petals, true, layout),
    ...parts(art.leaves, false, layout),
  ];
  for (const part of surfaces) cover.addPath(part.projected);
  let hovered;
  const mask = document.createElement("canvas");
  mask.width = water.cols;
  mask.height = water.rows;
  const ctx = mask.getContext("2d");
  // Match the two-cell border of the wave simulation. Pad by one cell
  // for the neighbouring samples used by both refraction renderers.
  ctx.save();
  ctx.translate(2.5, 2.5);
  ctx.scale(1 / water.cell, 1 / water.cell);
  ctx.fill(cover);
  ctx.lineWidth = 2.5 * water.cell;
  ctx.lineJoin = "round";
  ctx.stroke(cover);
  ctx.restore();
  water.setCover(ctx.getImageData(0, 0, mask.width, mask.height).data);
  ctx.lineWidth = 5 * scale;
  ctx.lineJoin = "round";
  return {
    src: art.src,
    paint(c, image) {
      for (const slice of slices) c.drawImage(image, ...slice);
    },
    point(x, y, tap = false) {
      hovered = ctx.isPointInPath(cover, x, y)
        ? surfaces.find((part) => ctx.isPointInPath(part.projected, x, y))
        : null;
      if (hovered) {
        hovered.x = (x - hovered.dx) / hovered.size;
        hovered.y = (y - hovered.dy) / hovered.size;
        if (tap) hovered.speed = 6;
      }
    },
    leave(reset = false) {
      hovered = null;
      if (reset) for (const part of surfaces) part.lift = part.speed = 0;
    },
    draw(c, image, dt, time) {
      // Paint back to front so a lifting leaf stays beneath the petals.
      for (let i = surfaces.length - 1; i >= 0; i--) {
        const part = surfaces[i];
        if (part.size > scale) {
          c.save();
          c.clip(part.projected);
          c.drawImage(
            image,
            part.dx,
            part.dy,
            art.width * part.size,
            art.height * part.size,
          );
          c.restore();
        }
        const active = hovered === part;
        if (!active && !part.lift && !part.speed) continue;
        const target = active ? 1 + 0.12 * Math.sin(time * 3.4) : 0;
        part.speed += ((target - part.lift) * 115 - part.speed * 14) * dt;
        part.lift += part.speed * dt;
        if (!active && Math.abs(part.lift) + Math.abs(part.speed) < 0.004)
          part.lift = part.speed = 0;
        if (part.lift <= 0) continue;
        const { x, y, lift, path, flower } = part;
        c.save();
        c.translate(part.dx, part.dy);
        c.scale(part.size, part.size);
        // Keep the original silhouette sealed around the raised texture.
        c.clip(path);
        c.save();
        c.translate(x, y - (flower ? 3 : 2) * lift);
        c.rotate((flower ? 0.014 : -0.019) * lift);
        c.scale(1 + 0.025 * lift, 1 + (flower ? 0.055 : 0.03) * lift);
        c.drawImage(image, -x, -y, art.width, art.height);
        c.restore();
        const sheen = c.createRadialGradient(
          x - 5,
          y - 8,
          0,
          x,
          y,
          flower ? 74 : 90,
        );
        sheen.addColorStop(0, "rgba(255,244,196,0.18)");
        sheen.addColorStop(0.65, "rgba(255,244,196,0)");
        sheen.addColorStop(1, "rgba(1,22,31,0.09)");
        c.globalAlpha = Math.min(1, lift);
        c.fillStyle = sheen;
        c.fill(path);
        c.restore();
      }
    },
    covers(x, y) {
      return ctx.isPointInPath(cover, x, y) || ctx.isPointInStroke(cover, x, y);
    },
  };
}
