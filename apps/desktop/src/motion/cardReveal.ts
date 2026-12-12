/**
 * Cómo aparece cada tarjeta de la grilla al entrar en pantalla (Seba, 2026-12-02): el efecto y la velocidad se eligen
 * (libraryGridPrefs.ts) y **nunca arrancan muchas a la vez**: las tarjetas que piden aparecer hacen cola y salen de a
 * una, separadas, con un tope de las que pueden estar animándose al mismo tiempo. Así un scroll lento no dispara una
 * ráfaga de animaciones juntas. Una tarjeta que ya salió de la vista cuando le toca el turno aparece sin animar.
 *
 * Los valores de cada efecto y de cada velocidad están en las dos tablas de abajo: es lo único que hay que tocar para
 * agregar un efecto o cambiar cuánto tarda. Las animaciones de Game Access no dependen del ajuste de movimiento reducido.
 */
import { gsap } from "./gsap";
import { coverImage, pixelReveal } from "./detailMorph";

export type RevealEffect = "rise" | "fade" | "slide" | "scale" | "pixels";
export const REVEAL_EFFECTS: readonly RevealEffect[] = ["rise", "fade", "slide", "scale", "pixels"];
export type RevealSpeed = "slow" | "normal" | "fast";
/** `duration`: lo que tarda una tarjeta; `gap`: lo que espera una tarjeta a que arranque la anterior; `parallel`: cuántas a la vez, como máximo. */
export const REVEAL_SPEEDS: Record<RevealSpeed, { duration: number; gap: number; parallel: number }> = {
  slow: { duration: 1.1, gap: .25, parallel: 3 },
  normal: { duration: .75, gap: .1, parallel: 4 },
  fast: { duration: .4, gap: .1, parallel: 99 },
};
export interface RevealSettings { effect: RevealEffect; speed: RevealSpeed }
export const DEFAULT_REVEAL: RevealSettings = { effect: "rise", speed: "fast" };

/** Cómo queda la tarjeta escondida y con qué ease llega. `before`: al salir por arriba (se siguió bajando); `after`: al salir por abajo (se volvió a subir). */
const EFFECTS: Record<RevealEffect, { hidden: gsap.TweenVars; before?: gsap.TweenVars; after?: gsap.TweenVars; ease: string }> = {
  rise: { hidden: { opacity: 0, y: 100 }, before: { opacity: 0, y: -100 }, after: { opacity: 0, y: 100 }, ease: "power3" },
  fade: { hidden: { opacity: 0 }, ease: "power1.out" },
  slide: { hidden: { opacity: 0, x: -80 }, ease: "power3.out" },
  scale: { hidden: { opacity: 0, scale: .6 }, ease: "back.out(1.4)" },
  pixels: { hidden: { opacity: 0 }, ease: "none" },
};
const RESET: gsap.TweenVars = { opacity: 1, x: 0, y: 0, scale: 1 };

/** Cuánto espera una tarjeta a que se cargue su portada antes de aparecer con otro efecto (la de cubitos la necesita). */
const COVER_WAIT_MS = 700;

interface Pending { element: HTMLElement; scroller: HTMLElement; settings: RevealSettings }
const queue = new Map<HTMLElement, Pending>();
const running = new Map<HTMLElement, () => void>();
let lastStart = 0;
let timer = 0;

/** Una tarjeta escondida, lista para que le toque el turno. `side` dice hacia dónde se fue si ya había aparecido. */
export function hideCard(element: HTMLElement, settings: RevealSettings, side?: "before" | "after"): void {
  cancelCard(element);
  const effect = EFFECTS[settings.effect];
  gsap.set(element, { ...RESET, ...(side && effect[side] ? effect[side] : effect.hidden), overwrite: true });
}

function cancelCard(element: HTMLElement): void {
  queue.delete(element);
  running.get(element)?.();
  running.delete(element);
  gsap.killTweensOf(element);
}

export const cardInView = (element: HTMLElement, scroller: HTMLElement): boolean => {
  const view = scroller.getBoundingClientRect(), box = (element.parentElement ?? element).getBoundingClientRect();
  return box.bottom > view.top && box.top < view.bottom;
};

function start({ element, scroller, settings }: Pending): void {
  if (!element.isConnected || !cardInView(element, scroller)) { gsap.set(element, RESET); return; }
  const speed = REVEAL_SPEEDS[settings.speed];
  const finish = () => { running.delete(element); pump(); };
  if (settings.effect === "pixels") {
    let stop: (() => void) | undefined;
    running.set(element, () => stop?.());
    // Los cubitos dibujan la portada: si todavía no cargó, espera un momento y si no, aparece con un fundido.
    const card = element.querySelector<HTMLElement>(".ga-bento-card") ?? element;
    const begin = () => {
      gsap.set(element, RESET);
      stop = pixelReveal(card, { duration: speed.duration * 1.6, onDone: finish });
    };
    if (coverImage(card)) begin();
    else {
      const watch = () => { if (coverImage(card)) { release(); begin(); } };
      const waited = window.setTimeout(() => { release(); gsap.to(element, { opacity: 1, duration: speed.duration, ease: "power1.out", onComplete: finish }); }, COVER_WAIT_MS);
      const release = () => { gsap.ticker.remove(watch); window.clearTimeout(waited); };
      gsap.ticker.add(watch);
      stop = release;
    }
    return;
  }
  const tween = gsap.to(element, { ...RESET, duration: speed.duration, ease: EFFECTS[settings.effect].ease, onComplete: finish });
  running.set(element, () => tween.kill());
}

/** Saca de la cola a las que les toca, de a una por `gap` y sin pasar el tope de las que se animan juntas. */
function pump(): void {
  window.clearTimeout(timer);
  timer = 0;
  while (queue.size) {
    const [element, next] = queue.entries().next().value as [HTMLElement, Pending];
    const speed = REVEAL_SPEEDS[next.settings.speed];
    const wait = lastStart + speed.gap * 1000 - performance.now();
    if (running.size >= speed.parallel) return; // al terminar una, `finish` vuelve a llamar acá
    if (wait > 0) { timer = window.setTimeout(pump, wait); return; }
    queue.delete(element);
    lastStart = performance.now();
    start(next);
  }
}

/** Pide que estas tarjetas aparezcan: salen de a una, en el orden en que se pidieron. */
export function revealCards(elements: Iterable<HTMLElement>, scroller: HTMLElement, settings: RevealSettings): void {
  for (const element of elements) {
    if (queue.has(element) || running.has(element) || Number(gsap.getProperty(element, "opacity")) >= 1) continue;
    queue.set(element, { element, scroller, settings });
  }
  pump();
}

/** Las tarjetas dejan de esperar y de animarse (se desmontan o se cambió el efecto). */
export function dropCards(elements: Iterable<HTMLElement>): void {
  for (const element of elements) cancelCard(element);
}
