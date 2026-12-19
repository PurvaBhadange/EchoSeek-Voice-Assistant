import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Pause, Play } from "lucide-react";
import { createPond } from "./pondScene.js";

const Pond = forwardRef(function Pond(_, ref) {
  const surface = useRef(null);
  const scene = useRef(null);
  const [paused, setPaused] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setPaused(preference.matches);
    preference.addEventListener("change", change);
    const pond = createPond(surface.current);
    scene.current = pond;
    return () => {
      pond?.destroy();
      scene.current = null;
      preference.removeEventListener("change", change);
    };
  }, []);
  useEffect(() => {
    scene.current?.pause(paused);
  }, [paused]);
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
        aria-disabled={paused}
        tabIndex={paused ? -1 : 0}
        onClick={(e) => scene.current?.impact(e.clientX, e.clientY)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!e.repeat)
              scene.current?.impact(innerWidth / 2, innerHeight / 2);
          }
        }}
      />
      <button
        type="button"
        className="motion"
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
