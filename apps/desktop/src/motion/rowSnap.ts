/**
 * Que las filas de una grilla entren completas (Seba, 2026-12-02), en Jugar y en el catálogo.
 *
 * 1. `fitRowPitch`: cuántas filas enteras caben en el espacio libre (dos, tres o cuatro) y a qué alto de fila habría que
 *    llevarlas para que el espacio se llene justo; si hay que estirar o achicar la carta más de `FIT_TOLERANCE`, no se toca
 *    (el tamaño de la tarjeta manda y la grilla solo se ajusta al soltar el scroll).
 * 2. `useRowSnap`: mientras el scroll se mueve (rueda, toque, la barra) es libre; cuando se detiene, la grilla se acomoda con
 *    una animación a una fila entera **en el sentido en que se movió**: un poco de rueda hacia abajo avanza a la fila
 *    siguiente y hacia arriba retrocede a la anterior, nunca vuelve de donde venía como un resorte (Seba, 2026-12-02).
 *    Arrastrando la barra, en cambio, se acomoda a la fila más cercana. Con el teclado o la selección no se acomoda.
 */
import { useEffect, type RefObject } from "react";
import { gsap } from "./gsap";

export const FIT_MIN_ROWS = 2;
export const FIT_MAX_ROWS = 4;
/** Cuánto se puede cambiar el alto de una fila para que entren filas enteras (15 %). */
export const FIT_TOLERANCE = 0.15;
/** Cuánto espera el scroll quieto para acomodarse, y cuánto dura el acomodo. */
const SETTLE_MS = 160;
const SNAP_TIME = 0.35;

/** El alto de fila que llena `free` con un número entero de filas, o null si habría que deformar las cartas de más. */
export function fitRowPitch(free: number, pitch: number): number | null {
  if (!(free > 0) || !(pitch > 0)) return null;
  const rows = Math.min(FIT_MAX_ROWS, Math.max(FIT_MIN_ROWS, Math.round(free / pitch)));
  const fitted = free / rows;
  return Math.abs(fitted / pitch - 1) <= FIT_TOLERANCE ? fitted : null;
}

/** Cuánto aire queda arriba de la fila a la que se acomoda (`--ga-snap-pad` de la base). */
export const snapPad = (element: HTMLElement): number => Number.parseFloat(getComputedStyle(element).getPropertyValue("--ga-snap-pad")) || 0;

export function useRowSnap(host: RefObject<HTMLElement>, slotSelector: string, scrollerSelector = ".library-section-scroll"): void {
  useEffect(() => {
    const scroller = host.current?.closest<HTMLElement>(scrollerSelector);
    if (!scroller) return;
    let timer = 0, tween: gsap.core.Tween | null = null, user = false, held = false, snapping = false, from = 0, dragged = false;
    const stop = () => { tween?.kill(); tween = null; snapping = false; };
    const settle = () => {
      timer = 0;
      if (!user || held || !host.current) return;
      user = false;
      const origin = from, nearest = dragged;
      dragged = false;
      const base = scroller.getBoundingClientRect().top - scroller.scrollTop;
      const pad = snapPad(scroller);
      const tops = [...new Set([...host.current.querySelectorAll<HTMLElement>(slotSelector)].map(slot => Math.round(slot.getBoundingClientRect().top - base)))].sort((a, b) => a - b);
      const max = scroller.scrollHeight - scroller.clientHeight;
      if (!tops.length || scroller.scrollTop >= max - 2) return;
      const here = scroller.scrollTop, rows = tops.map(top => Math.min(max, Math.max(0, top - pad)));
      const moved = here - origin;
      // Hacia abajo, la primera fila de adelante que no queda atrás (aunque se haya movido un poco, avanza una entera); hacia arriba, la inversa. Sin movimiento, la más cercana.
      const ahead = rows.find(row => row >= here - 1 && row > origin + 1), behind = [...rows].reverse().find(row => row <= here + 1 && row < origin - 1);
      const closest = rows.reduce((best, row) => (Math.abs(row - here) < Math.abs(best - here) ? row : best));
      const target = nearest || Math.abs(moved) < 1 ? closest : moved > 0 ? ahead ?? max : behind ?? 0;
      if (Math.abs(target - scroller.scrollTop) < 1) return;
      snapping = true;
      tween = gsap.to(scroller, { scrollTop: target, duration: SNAP_TIME, ease: "power2.out", onComplete: () => { snapping = false; tween = null; } });
    };
    const again = () => { window.clearTimeout(timer); timer = window.setTimeout(settle, SETTLE_MS); };
    const touched = () => { stop(); if (!user) from = scroller.scrollTop; user = true; again(); };
    const onScroll = () => { if (!snapping) again(); };
    const down = () => { stop(); held = true; dragged = true; if (!user) from = scroller.scrollTop; user = true; };
    const up = () => { if (held) { held = false; again(); } };
    scroller.addEventListener("wheel", touched, { passive: true });
    scroller.addEventListener("touchmove", touched, { passive: true });
    scroller.addEventListener("scroll", onScroll, { passive: true });
    scroller.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    const key = (event: KeyboardEvent) => { user = false; stop(); void event; };
    scroller.closest(".library-room")?.addEventListener("keydown", key as EventListener);
    return () => {
      window.clearTimeout(timer); stop();
      scroller.removeEventListener("wheel", touched); scroller.removeEventListener("touchmove", touched); scroller.removeEventListener("scroll", onScroll);
      scroller.removeEventListener("pointerdown", down); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      scroller.closest(".library-room")?.removeEventListener("keydown", key as EventListener);
    };
  }, [host, slotSelector, scrollerSelector]);
}
