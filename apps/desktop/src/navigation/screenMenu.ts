import { useSyncExternalStore } from "react";

/**
 * El menú de la pantalla (vault/Navegación por tiras.md §3d): la tecla del medio de la botonera del marco siempre
 * hace lo mismo —abrir un menú—, y lo único que cambia son los ítems. Por defecto son las secciones del lugar del
 * árbol en el que estás; una pantalla que tenga su propia navegación adentro (la colmena, por ejemplo) publica la
 * suya acá mientras está puesta y la tecla la muestra en lugar de las secciones.
 *
 * Los textos vienen ya traducidos: los arma la pantalla, que es la que sabe qué dicen.
 */
export interface ScreenMenuItem { id: string; text: string; current?: boolean }
export interface ScreenMenu { items: readonly ScreenMenuItem[]; pick: (id: string) => void }

let menu: ScreenMenu | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const announce = () => listeners.forEach(listener => listener());

export const getScreenMenu = () => menu;
export const useScreenMenu = () => useSyncExternalStore(subscribe, getScreenMenu, () => null);

export function setScreenMenu(next: ScreenMenu): void {
  menu = next;
  announce();
}

/** La pantalla se fue: la tecla vuelve a las secciones del árbol. */
export function clearScreenMenu(): void {
  if (!menu) return;
  menu = null;
  announce();
}
