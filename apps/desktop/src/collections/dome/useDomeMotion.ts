/**
 * El arrastre y la lupa del domo (de los hooks del componente que pasó Seba): no vuelven a dibujar React; cambian un
 * objeto y avanzan cuando el domo llama a `step`. Como el resto de la app, no atienden al «movimiento reducido».
 */
import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";

const DRAG_THRESHOLD = 6;

export function useInfiniteDrag(ref: RefObject<HTMLElement>, { throwMs = 380, stiffness = 9, wheelSpeed = .7 } = {}) {
  const state = useRef({ x: 0, y: 0, targetX: 0, targetY: 0, moved: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const s = state.current;
    let startX = 0, startY = 0, lastX = 0, lastY = 0, lastT = 0, vx = 0, vy = 0;
    const move = (event: PointerEvent) => {
      const now = performance.now(), dt = Math.max(1, now - lastT);
      const dx = event.clientX - lastX, dy = event.clientY - lastY;
      vx = vx * .7 + (dx / dt) * .3;
      vy = vy * .7 + (dy / dt) * .3;
      s.targetX += dx;
      s.targetY += dy;
      if (!s.moved && Math.hypot(event.clientX - startX, event.clientY - startY) > DRAG_THRESHOLD) {
        s.moved = true;
        el.dataset.dragging = "";
      }
      lastX = event.clientX; lastY = event.clientY; lastT = now;
    };
    const up = () => {
      delete el.dataset.dragging;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      // Una pausa antes de soltar es frenar: sin envión.
      if (performance.now() - lastT > 90) return;
      s.targetX += vx * throwMs;
      s.targetY += vy * throwMs;
      vx = vy = 0;
    };
    // En la ventana y sin capturar el puntero, para que el clic llegue a la baldosa.
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      s.moved = false;
      startX = lastX = event.clientX; startY = lastY = event.clientY;
      lastT = performance.now();
      vx = vy = 0;
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 32 : 1;
      const sideways = event.shiftKey && !event.deltaX;
      s.targetX -= (sideways ? event.deltaY : event.deltaX) * unit * wheelSpeed;
      s.targetY -= (sideways ? 0 : event.deltaY) * unit * wheelSpeed;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("wheel", wheel);
      lastT = 0;
      up();
    };
  }, [ref, throwMs, wheelSpeed]);

  const step = useCallback((dt: number) => {
    const s = state.current, t = 1 - Math.exp(-stiffness * dt);
    s.x += (s.targetX - s.x) * t;
    s.y += (s.targetY - s.y) * t;
  }, [stiffness]);

  return useMemo(() => ({ state, step }), [step]);
}

/** Dónde están la lupa y la luz: siguen al puntero y vuelven al centro cuando se va. */
export function usePointerFocus(ref: RefObject<HTMLElement>, { idle = .55, stiffness = 6 } = {}) {
  const state = useRef({ x: 0, y: 0, strength: 0, targetX: 0, targetY: 0, targetStrength: idle });
  const recenter = useCallback(() => {
    Object.assign(state.current, { targetX: 0, targetY: 0, targetStrength: idle });
  }, [idle]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const move = (event: PointerEvent) => {
      const box = el.getBoundingClientRect();
      Object.assign(state.current, {
        targetX: event.clientX - box.left - box.width / 2, targetY: event.clientY - box.top - box.height / 2, targetStrength: 1,
      });
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", recenter);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", recenter);
    };
  }, [ref, recenter]);

  const step = useCallback((dt: number) => {
    const s = state.current, t = 1 - Math.exp(-stiffness * dt);
    s.x += (s.targetX - s.x) * t;
    s.y += (s.targetY - s.y) * t;
    s.strength += (s.targetStrength - s.strength) * t;
  }, [stiffness]);

  return useMemo(() => ({ state, step, recenter }), [step, recenter]);
}
