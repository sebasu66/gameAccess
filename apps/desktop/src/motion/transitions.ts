/**
 * The app's one queue of transitions (Seba, 2026-10-30): changing mode, the grid and the library manager trading
 * places, a side panel coming or going, the side word changing... each is added here and they run one after the
 * other, never on top of each other. A step builds its own GSAP timeline (with its own timing) and the queue waits for
 * it to end before the next one starts. Continuous motion (hover, magnetic buttons, the ambient background) is not a
 * transition and does not go through the queue.
 */
import { debugLoggingEnabled } from "../debugLog";
import { narrate } from "../narrationLog";
import { gsap } from "./gsap";

/**
 * Los pasos de una animación, al registro, cuando el diagnóstico está prendido (Ctrl+Shift+L, `?debug_log=1`).
 * Seba, 2026-11-28: sin esto no hay forma de ver por qué una animación hace pasos de más —al cambiar de un mazo a
 * otro se encadenan dos transiciones enteras— y hay que adivinar mirándola.
 */
export function motionLog(step: string, detail?: Record<string, unknown>): void {
  if (!debugLoggingEnabled()) return;
  const extra = detail ? " " + Object.entries(detail).map(([key, value]) => `${key}=${String(value)}`).join(" ") : "";
  const line = `[MOTION] ${Math.round(performance.now())}ms ${step}${extra}`;
  // Queda en la consola del navegador además del registro, que en la vista previa no tiene a dónde ir.
  if (import.meta.env.DEV && typeof console !== "undefined") console.debug(line);
  void narrate(line, { area: "DEBUG" });
}

/** What a step returns: its timeline (or tween), any promise to wait for, or nothing when it had nothing to animate. */
type Step = () => gsap.core.Animation | Promise<unknown> | void;

// A step whose animation is killed halfway never ends: past its length (or this, for a plain promise) the queue moves on.
const SAFETY_MS = 400;
const PROMISE_MAX_MS = 4000;

let chain: Promise<void> = Promise.resolve();
let pending = 0;
// Dev only: each step's name, start and end (ms), in `window.__gaTransitionLog`, to see that they never overlap.
const devLog = (label: string) => {
  if (!import.meta.env.DEV || typeof window === "undefined") return () => undefined;
  const log = ((window as unknown as { __gaTransitionLog?: string[] }).__gaTransitionLog ??= []);
  const start = Math.round(performance.now());
  return () => { log.push(`${label} ${start}-${Math.round(performance.now())}`); };
};

/**
 * Adds a transition to the queue; resolves once it has run. `label` names it on the timeline (for debugging).
 * `maxMs` is only the anti-hang limit of a step that returns a promise: a step whose promise follows the real end of its
 * animations raises it, so a slow or hidden window never starts the next one on top.
 */
export function queueTransition(step: Step, label = "transition", maxMs = PROMISE_MAX_MS): Promise<void> {
  pending += 1;
  const run = chain.then(() => new Promise<void>(resolve => {
    let finished = false;
    const logged = devLog(label);
    const done = () => { if (finished) return; finished = true; pending -= 1; logged(); motionLog(`cola · termina ${label}`); resolve(); };
    motionLog(`cola · empieza ${label}`, { enEspera: pending - 1 });
    let result: ReturnType<Step>;
    try { result = step(); } catch { done(); return; }
    if (!result) { done(); return; }
    if (result instanceof gsap.core.Animation) {
      result.data = label;
      setTimeout(done, result.totalDuration() * 1000 + SAFETY_MS);
      result.eventCallback("onComplete", done);
      if (result.totalDuration() === 0 || result.progress() === 1) done();
      return;
    }
    setTimeout(done, maxMs);
    void result.then(done, done);
  }));
  chain = run;
  return run;
}

/** True while some transition is running or waiting its turn. */
export const transitionsBusy = () => pending > 0;

/** Waits until the browser has drawn what React just rendered (a new screen) before animating it. */
export const nextFrame = () => new Promise<void>(resolve => {
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => resolve());
  else setTimeout(resolve, 16);
});
