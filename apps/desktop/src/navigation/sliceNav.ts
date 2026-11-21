import { useSyncExternalStore } from "react";
import { NAVIGATION, type NavigationModeId } from "./navigationTree";

/**
 * Navegación por tiras (vault/Navegación por tiras.md §3): cuál de los cuatro modos está abierto, o `null` mientras
 * las cuatro tiras son toda la pantalla. No reemplaza a `navigationSelection.ts`: el árbol y la selección siguen
 * siendo los de siempre; esto solo dice si se está eligiendo modo o ya se eligió.
 */
let open: NavigationModeId | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const announce = () => listeners.forEach(listener => listener());

export const getOpenSlice = () => open;
export const useOpenSlice = () => useSyncExternalStore(subscribe, getOpenSlice, getOpenSlice);

/** Abre un modo: la capa de las cuatro tiras se va y esa tira pasa a ser la columna 1. */
export function openSlice(mode: NavigationModeId): void {
  if (open === mode) return;
  open = mode;
  announce();
}

/** Vuelve al estado de las cuatro tiras (el botón del §3.5). */
export function showSlices(): void {
  if (open === null) return;
  open = null;
  announce();
}

/** Tests y arranque. */
export function resetSliceNav(): void {
  open = null;
  announce();
}

/** El número que lleva cada tira (01–04), en el orden fijo del árbol. */
export const sliceNumber = (mode: NavigationModeId) =>
  String(NAVIGATION.findIndex(item => item.id === mode) + 1).padStart(2, "0");

/**
 * Los modos que ya se dibujan con una tira. P2 hace Ajustes sola, para medir el costo antes de las otras tres
 * (§5); los demás siguen con el menú de hoy hasta P3.
 */
export const SLICE_MODES: readonly NavigationModeId[] = ["settings"];
export const hasSlice = (mode: NavigationModeId) => SLICE_MODES.includes(mode);
