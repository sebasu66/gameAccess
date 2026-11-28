import { flushSync } from "react-dom";
import { loadShellLook } from "./shellLook";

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
  startViewTransition?: (callback: () => void) => { finished: Promise<void> };
};

/** Si ya hay una transición andando, la siguiente no espera: navegar siempre responde al toque. */
let running = false;

export function withPageTransition(change: () => void): void {
  const doc = document as ViewTransitionDocument;
  if (running || typeof doc.startViewTransition !== "function" || loadShellLook().pageMotion === "none") { change(); return; }
  running = true;
  // `flushSync` es lo que hace que React deje el contenido nuevo puesto **antes** de que el navegador saque la
  // segunda foto; sin eso la transición fotografía dos veces lo mismo y no se ve nada.
  const transition = doc.startViewTransition(() => { flushSync(change); });
  void transition.finished.catch(() => undefined).finally(() => { running = false; });
}
