/**
 * Cómo se ve la grilla de Jugar, a gusto de cada persona (Seba, 2026-12-02): cuántos juegos por fila (el tamaño de las
 * tarjetas), con qué efecto se dibuja cada una al aparecer, a qué velocidad y si los juegos se separan por categoría.
 * Se cambian con el lápiz de la grilla (LibraryGridEditor.tsx) y se guardan en este equipo, como las preferencias de
 * la portada (components/ga/slantArt.ts).
 */
import { useSyncExternalStore } from "react";
import type { RevealEffect, RevealSpeed } from "./motion/cardReveal";
import { REVEAL_EFFECTS, REVEAL_SPEEDS } from "./motion/cardReveal";
import { CARD_SIZES, type CardSize } from "./gridFit";

/** Juegos por fila: 0 es «automático» (lo que entra según el ancho de la ventana); si no, entre el mínimo y el máximo. */
export const GRID_PER_ROW_MIN = 3;
export const GRID_PER_ROW_MAX = 12;
export type GridGroup = "none" | "genre";
export const GRID_GROUPS: readonly GridGroup[] = ["none", "genre"];

export interface LibraryGridPrefs { perRow: number; effect: RevealEffect; speed: RevealSpeed; group: GridGroup; /** The shop's card size (gridFit.ts). */ size: CardSize }
export const DEFAULT_GRID_PREFS: LibraryGridPrefs = { perRow: 0, effect: "rise", speed: "fast", group: "none", size: "m" };

/** Lo guardado, corregido: un valor que ya no existe o está fuera de rango vuelve al de fábrica. */
export function sanitizeGridPrefs(raw: unknown): LibraryGridPrefs {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof LibraryGridPrefs, unknown>>;
  const perRow = typeof value.perRow === "number" && Number.isFinite(value.perRow) && value.perRow > 0
    ? Math.min(GRID_PER_ROW_MAX, Math.max(GRID_PER_ROW_MIN, Math.round(value.perRow))) : 0;
  return {
    perRow,
    size: CARD_SIZES.includes(value.size as CardSize) ? value.size as CardSize : DEFAULT_GRID_PREFS.size,
    effect: REVEAL_EFFECTS.includes(value.effect as RevealEffect) ? value.effect as RevealEffect : DEFAULT_GRID_PREFS.effect,
    speed: (value.speed as string) in REVEAL_SPEEDS ? value.speed as RevealSpeed : DEFAULT_GRID_PREFS.speed,
    group: GRID_GROUPS.includes(value.group as GridGroup) ? value.group as GridGroup : DEFAULT_GRID_PREFS.group,
  };
}

/** Un juego de preferencias guardado en este equipo bajo `key`: cada grilla (Jugar, la tienda) tiene el suyo. */
export function createGridPrefs(key: string) {
  const read = (): LibraryGridPrefs => { try { return sanitizeGridPrefs(JSON.parse(localStorage.getItem(key) ?? "{}")); } catch { return DEFAULT_GRID_PREFS; } };
  let state = read();
  const listeners = new Set<() => void>();
  const set = (patch: Partial<LibraryGridPrefs>) => {
    state = sanitizeGridPrefs({ ...state, ...patch });
    listeners.forEach(listener => listener());
    try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* sin lugar: el cambio vale hasta cerrar */ }
  };
  return {
    use: (): LibraryGridPrefs => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => state, () => state),
    set,
    reset: () => set(DEFAULT_GRID_PREFS),
  };
}
export type GridPrefsStore = ReturnType<typeof createGridPrefs>;

/** La grilla de Jugar. */
export const libraryGrid = createGridPrefs("ga.libraryGrid.v1");
const library = libraryGrid;
export const useLibraryGridPrefs = library.use;
export const setLibraryGridPrefs = library.set;
export const resetLibraryGridPrefs = library.reset;
/** La grilla de la tienda (el catálogo): las mismas opciones, guardadas aparte de las de Jugar. */
export const catalogGrid = createGridPrefs("ga.catalogGrid.v1");
