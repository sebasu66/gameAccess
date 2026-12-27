import { flushSync } from "react-dom";
import { screenSettled, setInstantScreens } from "../appScreen";
import { loadShellLook } from "./shellLook";
import { motionLog } from "../motion/motionDebug";

/**
 * El cambio de página, animado (Seba, 2026-11-28): «la navegación debe ser snappy, pero con transiciones». Con
 * `push`, la página que llega entra desde abajo y empuja a la que estaba hacia arriba, como cuando hay un aviso y
 * encima aparece otro; dura menos de medio segundo, así que no se siente como una espera.
 *
 * Lo hace el navegador con su propia transición de vistas: saca una foto de lo que hay, deja que React cambie el
 * contenido y anima las dos fotos. Por eso no hay que guardar la página anterior en memoria ni clonar nada, que
 * con la colmena o con ochenta tapas costaría caro. Las dos fotos y su recorrido se dibujan en
 * `navigation-shell.css`; acá solo se decide cuándo hay transición.
 *
 * Si el navegador no la tiene, o el jugador eligió `none`, el cambio se hace igual, seco: la navegación nunca
 * depende de que la animación ande.
 */
type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => { finished: Promise<void> };
};

/** Si ya hay una transición andando, la siguiente no espera: navegar siempre responde al toque. */
let running = false;

export function withPageTransition(change: () => void): void {
  const doc = document as ViewTransitionDocument;
  if (running || typeof doc.startViewTransition !== "function" || loadShellLook().pageMotion === "none") {
    motionLog("página · cambio inmediato", { motivo: running ? "transición activa" : typeof doc.startViewTransition !== "function" ? "sin soporte" : "sin animación" });
    change(); return;
  }
  running = true;
  motionLog("página · empieza transición");
  // `flushSync` es lo que hace que React deje el contenido nuevo puesto **antes** de que el navegador saque la
  // segunda foto; sin eso la transición fotografía dos veces lo mismo y no se ve nada.
  // The change of mode is instant meanwhile (appScreen.ts) and the picture of the new page waits until it is drawn.
  const transition = doc.startViewTransition(async () => {
    setInstantScreens(true);
    try { flushSync(change); await screenSettled(); motionLog("página · contenido listo para captura"); } finally { setInstantScreens(false); }
  });
  settling = transition.finished.catch(() => { motionLog("página · transición interrumpida"); }).finally(() => { running = false; motionLog("página · terminó transición"); });
}

/** Se cumple cuando termina el cambio de página que esté andando (enseguida, si no hay ninguno). */
let settling: Promise<void> = Promise.resolve();
export const whenPageSettled = (): Promise<void> => settling;
