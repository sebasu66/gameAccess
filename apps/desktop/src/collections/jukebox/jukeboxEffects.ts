import { useSyncExternalStore } from "react";

/** Cómo aparecen las imágenes de un juego cuando terminan de cargar. Lo elige el jugador y queda guardado. */
export const EFFECTS = ["circle", "cubes", "fade", "paint", "wipe"] as const;
export type JukeboxEffect = typeof EFFECTS[number];
const KEY = "gameaccess:rocola-efecto:v2";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const read = (): JukeboxEffect => {
  const saved = localStorage.getItem(KEY) as JukeboxEffect | null;
  return saved && EFFECTS.includes(saved) ? saved : "circle";
};
const choose = (next: JukeboxEffect) => { localStorage.setItem(KEY, next); listeners.forEach(listener => listener()); };

export function useJukeboxEffect() {
  return [useSyncExternalStore(subscribe, read, read), choose] as const;
}
