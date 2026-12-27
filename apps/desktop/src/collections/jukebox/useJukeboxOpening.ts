import { useCallback, useEffect, useState, type RefObject } from "react";
import { whenPageSettled } from "../../navigation/pageTransition";
import { motionLog } from "../../motion/motionDebug";
import { waitForCssAnimations } from "../../motion/cssAnimations";

let drawnThisSession = false;

/**
 * La apertura de la rocola, en orden (Seba, 2026-12-11): antes todo arrancaba a la vez, mientras la página todavía
 * estaba entrando, y se trababa. Ahora es una fila: primero entra la página; después se dibujan los diales y la
 * ficha (`entered`); después se abre la imagen del fondo (`revealed`); y solo cuando eso terminó se piden por
 * detrás las imágenes de los demás juegos (`calm`).
 */
export function useJukeboxOpening(root: RefObject<HTMLElement>, hasGame: boolean) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!hasGame) return;
    let alive = true;
    motionLog("rocola · espera transición de página");
    let frame = 0;
    void whenPageSettled().then(() => {
      if (!alive) return;
      frame = requestAnimationFrame(() => {
        motionLog(drawnThisSession ? "rocola · dibujo ya visto en la sesión" : "rocola · empieza dibujo");
        setStage(drawnThisSession ? 2 : 1);
      });
    });
    return () => { alive = false; cancelAnimationFrame(frame); };
  }, [hasGame]);
  useEffect(() => {
    const element = root.current;
    if (stage !== 1 || !element) return;
    let alive = true;
    void waitForCssAnimations(element, "ga-hub-line").then(() => {
      if (!alive) return;
      drawnThisSession = true;
      motionLog("rocola · terminó dibujo");
      setStage(2);
    });
    return () => { alive = false; };
  }, [root, stage]);
  const backdropDone = useCallback(() => {
    motionLog("rocola · terminó apertura del fondo");
    setStage(3);
  }, []);
  return { entered: stage >= 1, revealed: stage >= 2, calm: stage >= 3, backdropDone };
}
