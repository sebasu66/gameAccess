/**
 * Which screen (mode) fills the app (docs/GUI_DESIGN.md §0b): the games (catalog and library) or one of the screens
 * chosen from the frame. A screen is not a dialog: it has no close button, and one leaves it by choosing another mode.
 * While a screen is on, the games behind it are hidden (html.ga-screen-on) and the game detail closes (LibraryRoom).
 * Changing mode is one step of the transition queue (motion/transitions.ts), animated like the grid and the library
 * manager trading places: what is shown leaves upward and fades, then the new mode comes in from below.
 * Stage: prototype (docs/TAREA-pantallas-y-modos.md, P4, P5 and P8).
 */
import { useSyncExternalStore } from "react";
import { dur, gsap } from "./motion/gsap";
import { registerScreenProbe, startMotionDebug } from "./motion/motionDebug";
import { motionLog, nextFrame, queueTransition } from "./motion/transitions";
import { opensOn } from "./startupPreferences";
import { isRestricted } from "./accessRole";

export type AppScreen = "games" | "home" | "kids" | "settings" | "downloads";

/**
 * **La aplicación abre donde tiene que abrir, de una** (Seba, 2026-11-28). Antes empezaba siempre en los juegos y,
 * una vez lista, se iba a la pantalla elegida con su animación: se veía Explorar y enseguida un salto a Novedades.
 * La pantalla de arranque se decide acá, antes de dibujar nada, así que el primer cuadro ya es el bueno.
 */
const first: AppScreen = opensOn("home") ? "home" : "games";
/** La pantalla de arranque se dibuja visible: no hay cambio de modo que la traiga (GaScreen la nace escondida). */
export const bornVisible = (mode: AppScreen) => mode === first && screen === first && target === first;
let screen: AppScreen = first;
// The last mode asked for (queued changes run in order; asking again for it adds nothing).
let target: AppScreen = first;
if (typeof document !== "undefined" && first !== "games") document.documentElement.classList.add("ga-screen-on");
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Sent as soon as another mode is chosen (before the animation): the game detail closes on it. */
export const SCREEN_CHANGE_EVENT = "gameaccess:screen-change";

export const getAppScreen = () => screen;
registerScreenProbe(getAppScreen);
startMotionDebug();
export const useAppScreen = (): AppScreen => useSyncExternalStore(subscribe, getAppScreen, getAppScreen);

/** What a mode shows on the page: the games are the catalog's area, its top bar and the side word; a screen is itself. */
function shown(mode: AppScreen): Element[] {
  if (typeof document === "undefined") return [];
  // A screen by its own mode: while one replaces another, both are on the page for a moment (the old one until React
  // takes it away), and the new one must be the one brought in.
  const parts = mode === "games" ? [".app-shell > main", "header.topbar > :not(.topbar-actions)"] : [`.ga-screen[data-mode="${mode}"]`];
  return parts.flatMap(selector => Array.from(document.querySelectorAll(selector)));
}

function apply(next: AppScreen) {
  screen = next;
  if (typeof document !== "undefined") document.documentElement.classList.toggle("ga-screen-on", next !== "games");
  for (const listener of listeners) listener();
}

/** Deja la aplicación en una pantalla sin animarla, como si acabara de abrir ahí (tests). */
export function resetAppScreen(next: AppScreen = first): void {
  target = next;
  apply(next);
}

/** The places a child may not open (Seba, 2026-12-05): parental control, Settings, and the library manager's downloads. */
const PARENT_ONLY: readonly AppScreen[] = ["kids", "settings", "downloads"];

export function setAppScreen(next: AppScreen) {
  if (next === target) return;
  // Control is on and the parent has not typed the key in this run: the key dialog first; the screen opens once it is typed.
  // Entered without the parent's key while parental control is on: these sections are shut, nothing asks for the key here.
  if (PARENT_ONLY.includes(next) && isRestricted()) return;
  target = next;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SCREEN_CHANGE_EVENT));
  void queueTransition(() => change(next), `screen:${next}`);
}

/**
 * While the browser's page transition runs (navigation/pageTransition.ts) a change of mode must be instant: that
 * transition animates both pages, and this one's own fade would leave the OLD page on screen when the browser takes the
 * picture of the new one (a flash of a page too many, Seba 2026-12-03).
 */
let instant = false;
export const setInstantScreens = (on: boolean) => { instant = on; };
/** Resolves once the screen asked for is the one drawn (or after a few frames, whatever happens). */
export async function screenSettled(): Promise<void> {
  const until = performance.now() + 500;
  for (let frame = 0; frame < 30 && performance.now() < until; frame += 1) {
    if (screen === target && (target === "games" || shown(target).length)) return;
    await nextFrame();
  }
}

/**
 * Waits for a timeline to end, but never longer than it should take: a timeline whose targets another animation killed
 * never resolves, and the queue then stood still for its whole time limit (4 s) before the next change of mode could
 * start (Seba, 2026-12-04: leaving the store for Game Access took seconds).
 */
const finish = (timeline: gsap.core.Timeline, seconds: number) => new Promise<void>(resolve => {
  const done = () => resolve();
  timeline.eventCallback("onComplete", done);
  timeline.eventCallback("onInterrupt", done);
  window.setTimeout(done, (seconds + .3) * 1000);
});

/** One change of mode: the shown one leaves (0.2 s), the new one is put in place hidden, then comes in (0.5 s). */
async function change(next: AppScreen): Promise<void> {
  if (screen === next) return;
  const out = shown(screen);
  motionLog("pantalla · sale", { de: screen, a: next, elementos: out.length });
  const quick = instant;
  if (out.length && !quick) await finish(gsap.timeline().to(out, { opacity: 0, y: -16, duration: dur(.2), ease: "power2.in" }), dur(.2));
  // A newer request came while this one waited (the queue moves on after a time limit, so it may already have run and
  // found nothing to do): the newest one decides. Without this, a slow change to Home landed over big picture.
  if (next !== target) { gsap.set(out, { clearProps: "opacity,transform" }); if (target !== screen) void queueTransition(() => change(target), `screen:${target}`); return; }
  // A screen is born hidden (GaScreen); the games are hidden here before they show again.
  if (next === "games" && !quick) gsap.set(shown("games"), { opacity: 0 });
  apply(next);
  motionLog("pantalla · entra", { pantalla: next });
  gsap.set(out, { clearProps: "opacity,transform" });
  // The games are drawn again from nothing (LibraryRoom draws nothing under another screen) and that takes a long frame:
  // the fade-in starts after it, or it would be over before the first frame that shows the games.
  if (next === "games") await nextFrame();
  let into = shown(next);
  // The new screen is React's to render: wait a few frames for it.
  for (let frame = 0; frame < 10 && !into.length; frame += 1) { await nextFrame(); into = shown(next); }
  if (quick) { gsap.set(into, { clearProps: "opacity,transform" }); return; }
  if (!into.length) return;
  await finish(gsap.timeline().fromTo(into, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: dur(.5), ease: "expo.out", clearProps: "opacity,transform" }), dur(.5));
}
