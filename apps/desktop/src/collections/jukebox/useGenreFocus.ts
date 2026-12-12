import { useCallback, useEffect, useRef, useState } from "react";
import type { DialFocus } from "./JukeboxDials";

/** Cuánto sigue «eligiendo género» después de girarlo, con el puntero quieto encima, y al sacarlo. */
const AFTER_SPIN = 1500, RESTING = 6000, AFTER_LEAVE = 700;

/**
 * Cuál de los dos diales se está usando. El de géneros toma el foco al girarlo o al pasarle el puntero, y lo suelta al
 * rato de dejarlo quieto, al sacar el puntero o en cuanto se gira el de juegos.
 */
export function useGenreFocus() {
  const [focus, setFocus] = useState<DialFocus>("games");
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const release = useCallback(() => { clearTimeout(timer.current); setFocus("games"); }, []);
  const hold = useCallback((ms: number) => {
    clearTimeout(timer.current);
    setFocus("genres");
    timer.current = setTimeout(() => setFocus("games"), ms);
  }, []);
  const use = useCallback(() => hold(AFTER_SPIN), [hold]);
  const hover = useCallback(() => hold(RESTING), [hold]);
  const leave = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(() => setFocus("games"), AFTER_LEAVE); }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { focus, use, hover, leave, release };
}
