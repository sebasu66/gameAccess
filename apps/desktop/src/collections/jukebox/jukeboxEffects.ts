import { useState } from "react";

/** Cómo aparecen las imágenes de un juego cuando terminan de cargar. Lo elige el jugador y queda guardado. */
export const EFFECTS = ["circle", "cubes", "fade", "paint", "wipe"] as const;
export type JukeboxEffect = typeof EFFECTS[number];
const KEY = "gameaccess:rocola-efecto:v2";

export function useJukeboxEffect() {
  const [effect, setEffect] = useState<JukeboxEffect>(() => {
    const saved = localStorage.getItem(KEY) as JukeboxEffect | null;
    return saved && EFFECTS.includes(saved) ? saved : "circle";
  });
  const choose = (next: JukeboxEffect) => { localStorage.setItem(KEY, next); setEffect(next); };
  return [effect, choose] as const;
}
