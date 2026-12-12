/**
 * El ciclo de un logo animado (se traza, se queda a la vista y cada tanto se desdibuja y se vuelve a trazar). Vale para
 * cualquier logo que se anime así.
 *
 * Sin foco la animación se detiene, **pero solo con el logo a la vista**: si se pierde el foco en plena transición
 * (trazándose o desdibujándose), la transición termina y recién entonces se detiene, así nunca queda a medias.
 * Los minutos de espera cuentan solo con foco.
 *
 * `drawMs`: lo que tarda en trazarse entero; `eraseMs`: lo que tarda en desdibujarse; `holdMs`: cuánto se queda a la vista.
 */
import { useEffect, useState } from "react";

export function useBrandCycle(drawMs: number, eraseMs: number, holdMs: number) {
  const [phase, setPhase] = useState<"draw" | "erase">("draw");
  const [focused, setFocused] = useState(() => document.hasFocus());
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const on = () => setFocused(true), off = () => setFocused(false);
    window.addEventListener("focus", on); window.addEventListener("blur", off);
    return () => { window.removeEventListener("focus", on); window.removeEventListener("blur", off); };
  }, []);
  // A la vista = ya trazado entero; mientras se traza o se desdibuja, no.
  useEffect(() => {
    setVisible(false);
    if (phase !== "draw") return undefined;
    const timer = window.setTimeout(() => setVisible(true), drawMs);
    return () => window.clearTimeout(timer);
  }, [phase, drawMs]);
  useEffect(() => {
    if (phase === "erase") {
      // Desdibujarse termina siempre, tenga foco o no: lo que queda a la vista es el trazado.
      const timer = window.setTimeout(() => setPhase("draw"), eraseMs);
      return () => window.clearTimeout(timer);
    }
    if (!focused || !visible) return undefined;
    const timer = window.setTimeout(() => setPhase("erase"), holdMs);
    return () => window.clearTimeout(timer);
  }, [phase, focused, visible, eraseMs, holdMs]);
  return { phase, paused: !focused && visible };
}
