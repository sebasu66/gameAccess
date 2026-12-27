import { useSyncExternalStore } from "react";

/**
 * **Quién decide si suena algo** (Seba, 2026-12-11): todos los sonidos de la aplicación le preguntan acá antes de
 * ejecutarse (`soundsOn()`), y el jugador lo cambia desde el pie de la ventana (navigation/SoundSwitch.tsx).
 *   silent  nada suena, y ni siquiera se prepara el audio: no se carga nada en memoria hasta que se vuelve a prender.
 *   rare    solo lo importante: la apertura de la aplicación y la de las colecciones al navegar (`soundsOn()`).
 *   always  además los de usar los controles y los de los avisos (`extraSoundsOn()`).
 */
export const SOUND_MODES = ["always", "rare", "silent"] as const;
export type SoundMode = typeof SOUND_MODES[number];
const KEY = "gameaccess:sonido-modo:v1";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function getSoundMode(): SoundMode {
  try {
    const saved = localStorage.getItem(KEY) as SoundMode | null;
    return saved && SOUND_MODES.includes(saved) ? saved : "rare";
  } catch { return "rare"; }
}

export function setSoundMode(mode: SoundMode): void {
  try { localStorage.setItem(KEY, mode); } catch { /* the choice lasts until the app closes */ }
  current = mode;
  if (mode === "silent" && typeof document !== "undefined") document.querySelectorAll<HTMLMediaElement>("video, audio").forEach(hush);
  listeners.forEach(listener => listener());
}

let current: SoundMode | null = null;
const mode = (): SoundMode => current ?? (current = getSoundMode());

// Silencio es absoluto (Seba): tampoco suenan los videos. Se atrapa acá, en un solo lugar, para todos los reproductores.
const hush = (media: HTMLMediaElement) => { if (!media.muted) media.muted = true; };
if (typeof document !== "undefined") {
  for (const event of ["play", "volumechange"]) document.addEventListener(event, ({ target }) => {
    if (target instanceof HTMLMediaElement && mode() === "silent") hush(target);
  }, true);
}

/** Lo primero que hace cualquier sonido: si el jugador lo silenció, no suena ni se prepara. */
export const soundsOn = (): boolean => mode() !== "silent";

/** Los sonidos de usar los controles y de los avisos: solo en `always`. El modo de navegación se queda con lo importante. */
export const extraSoundsOn = (): boolean => mode() === "always";

export const useSoundMode = (): SoundMode => useSyncExternalStore(subscribe, mode, mode);

/** La siguiente forma de la perilla: siempre, espaciado, silencio, y otra vez. */
export const nextSoundMode = (now: SoundMode): SoundMode => SOUND_MODES[(SOUND_MODES.indexOf(now) + 1) % SOUND_MODES.length];
