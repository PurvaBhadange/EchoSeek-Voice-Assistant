import React, { useRef, useEffect } from "react";
import { Square } from "lucide-react";

// Project two circular orbits from 3D space. Draw each far half before
// masking out the sphere, so the near halves pass in front of the glass.
function Orbit({ active }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = 520 * scale;
    canvas.height = 320 * scale;
    ctx.setTransform(scale, 0, 0, scale, 260 * scale, 160 * scale);
    const tau = Math.PI * 2;
    let frame,
      last = -100,
      visible = true;
    const stars = Array.from({ length: 210 }, (_, i) => ({
      phase: i * 2.39996,
      r: 112 + ((i * 53) % 99),
      size: 0.4 + (i % 7) * 0.14,
    }));
    function star(x, y, r, color) {
      const light = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
      light.addColorStop(0, "#fffdea");
      light.addColorStop(0.17, color);
      light.addColorStop(1, "transparent");
      ctx.fillStyle = light;
      ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
    }
    function draw(now = 0) {
      if (!reduce.matches && visible) frame = requestAnimationFrame(draw);
      if (now - last < 40 && now) return;
      last = now;
      const t = reduce.matches ? 0 : now * (active ? 0.0009 : 0.00017);
      ctx.clearRect(-260, -160, 520, 320);
      ctx.fillStyle = "#fff2cb";
      for (const { r, phase, size } of stars) {
        const angle = phase + t * 0.09;
        ctx.globalAlpha =
          (0.5 + 0.45 * Math.sin(t * 5 + phase * 9)) * (1 - (r - 110) / 120);
        ctx.beginPath();
        ctx.arc(r * Math.cos(angle), r * Math.sin(angle) * 0.67, size, 0, tau);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (const near of [false, true]) {
        if (near) {
          ctx.globalCompositeOperation = "destination-out";
          ctx.beginPath();
          ctx.arc(0, 0, 99, 0, tau);
          ctx.fill();
          ctx.globalCompositeOperation = "source-over";
        }
        for (const [r, tilt, angle, speed, phase, color] of [
          [193, 0.285, 0.24, -0.78, 2.7, "#a4ccff"],
          [177, 0.386, -0.32, 1, 0.47, "#ffd797"],
        ]) {
          const pitch = tilt + 0.035 * Math.sin(t * 1.7 + phase);
          const project = (a) => {
            const z = r * Math.sin(a) * Math.cos(pitch);
            const k = 1100 / (1100 - z);
            return [
              k * r * Math.cos(a),
              k * r * Math.sin(a) * Math.sin(pitch),
              k,
            ];
          };
          ctx.save();
          ctx.rotate(angle + Math.sin(t * 0.85) * 0.055);
          ctx.beginPath();
          for (let i = 0; i <= 160; i++) {
            const [x, y] = project((near ? 0 : Math.PI) + (Math.PI * i) / 160);
            ctx.lineTo(x, y);
          }
          ctx.lineWidth = near ? 1.2 : 0.9;
          ctx.strokeStyle = color + (near ? "bf" : "72");
          ctx.shadowColor = color;
          ctx.shadowBlur = near ? 6 : 0;
          ctx.stroke();
          ctx.shadowBlur = 0;
          for (const offset of [0, 2.3, 4.2]) {
            const a = t * speed + phase + offset;
            if (Math.sin(a) >= 0 !== near) continue;
            const [x, y, k] = project(a);
            const radius = k * (offset ? 2.7 : 6);
            star(x, y, radius, color);
            ctx.beginPath();
            ctx.arc(x, y, radius * 0.75, 0, tau);
            ctx.fillStyle = "#fff7da";
            ctx.fill();
          }
          ctx.restore();
        }
      }
    }
    function restart() {
      cancelAnimationFrame(frame);
      draw();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });
    observer.observe(canvas);
    reduce.addEventListener("change", restart);
    restart();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      reduce.removeEventListener("change", restart);
    };
  }, [active]);
  return <canvas className="orbits" ref={ref} aria-hidden="true" />;
}

function GoldMic() {
  return (
    <svg className="capsule" aria-hidden="true" viewBox="0 0 90 120">
      <defs>
        <linearGradient id="alloy">
          <stop stopColor="#b17438" />
          <stop offset=".08" stopColor="#ffdb9d" />
          <stop offset=".27" stopColor="#fff6d4" />
          <stop offset=".55" stopColor="#fbd49b" />
          <stop offset=".88" stopColor="#c88746" />
          <stop offset="1" stopColor="#ffe5ac" />
        </linearGradient>
        <linearGradient id="shine" x2="0" y2="1">
          <stop stopColor="#fff7cb" />
          <stop offset=".6" stopColor="#ffcc82" stopOpacity="0" />
          <stop offset="1" stopColor="#784022" stopOpacity=".65" />
        </linearGradient>
      </defs>
      <g stroke="url(#alloy)" strokeWidth="7" strokeLinecap="round" fill="none">
        <path d="M10 52v5a35 35 0 0 0 70 0v-5M29 111h32" />
      </g>
      <rect x="41" y="92" width="8" height="19" fill="url(#alloy)" />
      <rect
        x="21"
        y="5"
        width="48"
        height="74"
        rx="24"
        fill="url(#alloy)"
        stroke="#ffdeaa"
        strokeWidth="1.4"
      />
      <rect x="21" y="5" width="48" height="74" rx="24" fill="url(#shine)" />
      {[28, 37, 46, 55].map((y) => (
        <path
          key={y}
          d={"M22 " + y + "h11 M57 " + y + "h11"}
          fill="none"
          stroke="#483022"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}
export default function Orb({ active, disabled, onClick }) {
  function tilt(e) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    e.currentTarget.style.setProperty("--rx", -y * 30 + "deg");
    e.currentTarget.style.setProperty("--ry", x * 30 + "deg");
  }
  return (
    <div className="planet">
      <button
        className="orb"
        type="button"
        aria-label={active ? "Stop recording" : "Start recording"}
        disabled={disabled}
        onClick={onClick}
        onPointerMove={tilt}
        onPointerLeave={(e) => e.currentTarget.removeAttribute("style")}
      >
        {active ? <Square fill="currentColor" /> : <GoldMic />}
      </button>
      <Orbit active={active} />
    </div>
  );
}
