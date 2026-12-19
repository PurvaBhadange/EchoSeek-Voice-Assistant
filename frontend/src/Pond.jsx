import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Pause, Play } from "lucide-react";
import { createPond } from "./pondScene.js";

const Pond = forwardRef(function Pond({ active }, ref) {
  const surface = useRef(null);
  const scene = useRef(null);
  const layer = useRef(null);
  const lastPoint = useRef(null);
  const touch = useRef(null);
  // Touch events continue during a vertical pan after pointercancel. Let
  // the browser scroll, but keep the wake following the same fingertip.
  function drag(event) {
    const point = event.touches[0];
    const prev = touch.current;
    if (point && prev?.identifier === point.identifier)
      scene.current?.trail(
        prev.clientX,
        prev.clientY,
        point.clientX,
        point.clientY,
      );
    touch.current = point;
  }
  function move(event) {
    if (event.pointerType === "touch") return;
    const { pointerId, clientX: x, clientY: y } = event;
    const prev = lastPoint.current;
    if (prev?.pointerId === pointerId)
      scene.current?.trail(prev.x, prev.y, x, y);
    lastPoint.current = { pointerId, x, y };
  }
  function leave() {
    lastPoint.current = null;
  }
  const [paused, setPaused] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setPaused(preference.matches);
    preference.addEventListener("change", change);
    const pond = createPond(surface.current, layer.current);
    scene.current = pond;
    return () => {
      pond?.destroy();
      scene.current = null;
      preference.removeEventListener("change", change);
    };
  }, []);
  useEffect(() => {
    scene.current?.pause(paused || !active);
  }, [paused, active]);
  useImperativeHandle(
    ref,
    () => ({
      splash(origin) {
        const box = origin?.getBoundingClientRect();
        if (!box) return;
        const y = box.top + box.height / 2;
        scene.current?.impact(
          box.left + box.width / 2,
          y > 0 && y < innerHeight ? y : innerHeight / 2,
          1.15,
        );
      },
    }),
    [],
  );
  const label = paused ? "Play pond animation" : "Pause pond animation";
  return (
    <>
      <canvas
        className="pond"
        ref={surface}
        role="button"
        aria-label="Make a splash in the pond"
        aria-disabled={paused || !active}
        tabIndex={paused || !active ? -1 : 0}
        onTouchStart={drag}
        onTouchMove={drag}
        onTouchEnd={drag}
        onTouchCancel={drag}
        onPointerEnter={move}
        onPointerMove={move}
        onPointerLeave={leave}
        onPointerCancel={leave}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          move(e);
          scene.current?.impact(e.clientX, e.clientY);
        }}
        onClick={(e) => {
          if (e.detail === 0)
            scene.current?.impact(innerWidth / 2, innerHeight / 2);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!e.repeat)
              scene.current?.impact(innerWidth / 2, innerHeight / 2);
          }
        }}
      />
      <canvas className="water-layer" ref={layer} hidden aria-hidden="true" />
      <button
        type="button"
        className="motion"
        aria-pressed={paused}
        aria-label={label}
        title={label}
        onClick={() => setPaused(!paused)}
      >
        {paused ? <Play /> : <Pause />}
      </button>
    </>
  );
});
export default Pond;
