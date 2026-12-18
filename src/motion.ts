import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useSize() {
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight });
  useLayoutEffect(() => {
    const onResize = () => setSize({ width: innerWidth, height: innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}

// Frame-rate independent easing, with no animation loop while the scene is idle.
export function useEase(goal: number, speed: number, initial = goal) {
  const [value, setValue] = useState(initial);
  const current = useRef(initial);
  useLayoutEffect(() => {
    if (reducedMotion()) {
      current.current = goal;
      setValue(goal);
      return;
    }
    let frame = 0;
    let last = performance.now();
    const animate = (now: number) => {
      const dt = Math.min(64, Math.max(0, now - last));
      last = now;
      const next = goal + (current.current - goal) * Math.exp(-speed * dt / 1000);
      current.current = Math.abs(next - goal) < 0.0005 || reducedMotion() ? goal : next;
      setValue(current.current);
      if (current.current !== goal) frame = requestAnimationFrame(animate);
    };
    if (current.current !== goal) frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [goal, speed]);
  return value;
}

export function useKeys(onKey: (key: string) => void) {
  useLayoutEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey ||
          document.querySelector("dialog[open], [data-overlay]") ||
          (e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "Enter" && (e.target as HTMLElement).closest("button, a")) return;
      onKey(e.key);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [onKey]);
}

type Drag = { id: number; x: number; y: number; time: number; velocity: number; moved: boolean };

// Positive motion means advancing along the exhibition. The rotunda accepts
// either axis, while the hanging line tracks horizontal drags only.
export function usePan(move: (pixels: number, wheel: boolean) => void, settle: (velocity: number) => void, bothAxes = false) {
  const drag = useRef<Drag | null>(null);
  const wheel = useRef<number>(0);
  const suppressClick = useRef(false);
  useEffect(() => () => clearTimeout(wheel.current), []);
  const finish = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (d.moved) settle(e.type === "pointercancel" || e.timeStamp - d.time > 80 ? 0 : d.velocity);
    drag.current = null;
  };
  return {
    onPointerDown(e: ReactPointerEvent) {
      if (e.button !== 0 || !e.isPrimary) return;
      clearTimeout(wheel.current);
      suppressClick.current = false;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, velocity: 0, moved: false };
    },
    onPointerMove(e: ReactPointerEvent) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dx = d.x - e.clientX, dy = d.y - e.clientY;
      const delta = bothAxes && Math.abs(dy) > Math.abs(dx) ? dy : dx;
      if (!d.moved && Math.abs(delta) <= 3) return;
      if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
      suppressClick.current = d.moved = true;
      const speed = delta / Math.max(1, e.timeStamp - d.time);
      d.velocity = d.velocity * 0.6 + speed * 0.4;
      d.time = e.timeStamp;
      d.x = e.clientX;
      d.y = e.clientY;
      move(delta, false);
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onClickCapture(e: React.MouseEvent) {
      if (suppressClick.current && e.detail) {
        e.stopPropagation();
        e.preventDefault();
        suppressClick.current = false;
      }
    },
    onWheel(e: React.WheelEvent) {
      if (e.ctrlKey) return;
      const amount = (e.deltaX + e.deltaY) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      move(Math.max(-120, Math.min(120, amount)), true);
      clearTimeout(wheel.current);
      wheel.current = window.setTimeout(() => settle(0), 130);
    }
  };
}
