/**
 * El diagnóstico de las animaciones, con su propia etiqueta `[MOTION]` y su propio interruptor (Seba, 2026-12-02):
 * se prende y se apaga aparte del resto del registro.
 *
 *   - `?debug_motion=1` en la dirección, `localStorage["gameaccess:debug_motion"] = "true"`, o Ctrl+Shift+M.
 *
 * Dice dos cosas: los pasos de cada transición (`motionLog`) y, cada medio segundo, cuántas animaciones de GSAP hay
 * corriendo a la vez, cuántas son de la pantalla que se ve y cuántas están en una pantalla oculta o fuera de la página,
 * que es trabajo que no se ve (`sampleMotion`).
 */
import { gsap } from "./gsap";
import { narrate } from "../narrationLog";

const STORAGE_KEY = "gameaccess:debug_motion";
const SAMPLE_MS = 500;

let override: boolean | null = null;
const listeners = new Set<(enabled: boolean) => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function readFlag(): boolean {
  if (override !== null) return override;
  if (typeof window === "undefined") return false;
  try {
    if (localStorage.getItem(STORAGE_KEY) === "true") return true;
    if (new URLSearchParams(window.location.search).get("debug_motion") === "1") return true;
  } catch { /* storage or address blocked: the diagnostic stays off */ }
  return false;
}

export const motionDebugEnabled = (): boolean => readFlag();

export function subscribeMotionDebug(listener: (enabled: boolean) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setMotionDebug(enabled: boolean): void {
  override = enabled;
  try { localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false"); } catch (error) { console.warn("[MOTION] no se pudo guardar el interruptor", error); }
  void narrate(`Motion diagnostics ${enabled ? "ACTIVATED" : "DEACTIVATED"}.`, { area: "MOTION" });
  listeners.forEach(listener => listener(enabled));
  syncSampler();
}

export function toggleMotionDebug(): boolean {
  setMotionDebug(!readFlag());
  return readFlag();
}

/** Tests: back to what the address and the storage say. */
export function resetMotionDebugForTests(): void {
  override = null;
  listeners.clear();
  stopSampler();
  seen = new WeakSet();
  lastLine = "";
}

/** One line of the log, with the [MOTION] tag; also on the browser console in a dev build (the preview has no log). */
export function motionLog(step: string, detail?: Record<string, unknown>): void {
  if (!readFlag()) return;
  const extra = detail ? " " + Object.entries(detail).map(([key, value]) => `${key}=${String(value)}`).join(" ") : "";
  const line = `[MOTION] ${Math.round(performance.now())}ms ${step}${extra}`;
  if (import.meta.env.DEV && typeof console !== "undefined") console.debug(line);
  void narrate(line, { area: "MOTION" });
}

/** Which screen is showing (appScreen.ts tells it at load; this file cannot import it without a cycle). */
let currentScreen: () => string = () => "games";
export const registerScreenProbe = (probe: () => string) => { currentScreen = probe; };

export interface MotionSample {
  /** Animations running now (tweens, not their timelines). */
  active: number;
  /** Started since the last sample. */
  started: number;
  /** In the screen that is showing, or outside every screen (the frame, the background). */
  visible: number;
  /** In a hidden screen or a detached element: work nobody sees. */
  unseen: number;
  /** How many unseen ones per place, e.g. `games: 3`. */
  unseenBy: Record<string, number>;
}

/** Which screen an element belongs to: a `.ga-screen` by its mode, the games' area, or "global". */
function placeOf(element: Element): string {
  const screen = element.closest(".ga-screen");
  if (screen) return screen.getAttribute("data-mode") ?? "screen";
  if (element.closest(".app-shell > main, header.topbar")) return element.closest("header.topbar-actions, .topbar-actions") ? "global" : "games";
  return "global";
}

function isSeen(element: Element, screen: string): boolean {
  if (!element.isConnected || element.getClientRects().length === 0) return false;
  if (getComputedStyle(element).visibility === "hidden") return false;
  const place = placeOf(element);
  return place === "global" || place === screen;
}

let seen = new WeakSet<object>();

/** What GSAP is running at this moment, sorted into what the player can see and what he cannot. */
export function sampleMotion(screen: string = currentScreen()): MotionSample {
  const sample: MotionSample = { active: 0, started: 0, visible: 0, unseen: 0, unseenBy: {} };
  const tweens = gsap.globalTimeline.getChildren(true, true, false).filter(tween => !tween.paused() && tween.progress() < 1);
  for (const tween of tweens) {
    sample.active += 1;
    if (!seen.has(tween)) { seen.add(tween); sample.started += 1; }
    const targets = (tween as gsap.core.Tween).targets().filter((target): target is Element => typeof Element !== "undefined" && target instanceof Element);
    // A tween on plain objects (a counter, a proxy) has nothing to hide.
    if (!targets.length || targets.some(target => isSeen(target, screen))) { sample.visible += 1; continue; }
    sample.unseen += 1;
    const place = placeOf(targets[0]);
    const key = targets[0].isConnected ? place : "fuera-de-la-pagina";
    sample.unseenBy[key] = (sample.unseenBy[key] ?? 0) + 1;
  }
  return sample;
}

let lastLine = "";
function report(): void {
  const screen = currentScreen();
  const sample = sampleMotion(screen);
  if (!sample.active && !lastLine) return;
  const by = Object.entries(sample.unseenBy).map(([place, count]) => `${place}×${count}`).join(",");
  const line = `animaciones activas=${sample.active} nuevas=${sample.started} visibles=${sample.visible} ocultas=${sample.unseen}${by ? ` (${by})` : ""} pantalla=${screen}`;
  const body = line.replace(/nuevas=\d+ /, "");
  if (body === lastLine) return;
  lastLine = body;
  motionLog(line);
}

function stopSampler() {
  if (timer !== undefined) { clearInterval(timer); timer = undefined; }
}
function syncSampler() {
  if (typeof window === "undefined") return;
  if (readFlag() && timer === undefined) timer = setInterval(report, SAMPLE_MS);
  else if (!readFlag()) stopSampler();
}
/** Starts the sampler if the address or the storage already ask for it (the app calls this once at start). */
export const startMotionDebug = syncSampler;

/** Ctrl+Shift+M, outside the text fields. */
export function motionDebugShortcut(event: KeyboardEvent): boolean {
  const element = event.target as HTMLElement | null;
  return Boolean(event.code === "KeyM" && event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey && !event.repeat && !event.isComposing && !(element?.closest("input,textarea,select,[contenteditable=true]")));
}
