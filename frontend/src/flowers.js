// Petal contours in the original artwork's pixel coordinates. Keep both the
// hit test and the wave grid tied to the same image as the pond is resized.
const wide = {
  src: "/pond.webp",
  width: 1672,
  height: 941,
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
  width: 941,
  height: 1672,
  petals: `
    M18 269 L38 266 L32 243 L47 248 L49 237 L58 242 L65 232 L74 242
    L81 239 L83 245 L94 242 L92 263 L111 262 L98 278 L107 288 L84 292
    L83 307 L59 296 L36 299 L41 285 Z
    M832 1521 L847 1522 L846 1495 L857 1499 L862 1494 L868 1499 L875 1487
    L884 1497 L895 1491 L898 1509 L913 1503 L910 1519 L922 1518
    L906 1535 L916 1543 L889 1549 L880 1560 L866 1559 L860 1548
    L839 1551 L844 1537 Z`,
};

export function flowerMask(width, height, water) {
  const art = width > height ? wide : tall;
  const petals = new Path2D(art.petals);
  const mask = document.createElement("canvas");
  mask.width = water.cols;
  mask.height = water.rows;
  const ctx = mask.getContext("2d");
  // Match the two-cell border of the wave simulation. Pad by one cell
  // for the neighbouring samples used by both refraction renderers.
  ctx.save();
  ctx.translate(2.5, 2.5);
  const sx = width / (art.width * water.cell),
    sy = height / (art.height * water.cell);
  ctx.scale(sx, sy);
  ctx.fill(petals);
  ctx.lineWidth = 2.5 / Math.min(sx, sy);
  ctx.lineJoin = "round";
  ctx.stroke(petals);
  ctx.restore();
  water.setCover(ctx.getImageData(0, 0, mask.width, mask.height).data);
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  return {
    src: art.src,
    covers(x, y) {
      const px = (x * art.width) / width,
        py = (y * art.height) / height;
      return (
        ctx.isPointInPath(petals, px, py) || ctx.isPointInStroke(petals, px, py)
      );
    },
  };
}
