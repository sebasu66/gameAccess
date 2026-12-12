/**
 * Si la lupa del tercer nivel está abierta, y dónde quedó su bulbo.
 *
 * La forma de la lupa no es un dibujo aparte: es **la misma forma que resalta el ítem elegido** del menú, que se
 * ensancha a la derecha hasta volverse el bulbo (Seba, 2026-11-19: «si puedes agarrar la forma que estamos usando
 * ahora, ese sería el mango»). Esa forma la genera SceneNavigation midiendo la fila, así que el estado vive acá, en
 * el medio: el control (SubmodeLens) la abre y la cierra, y el marco —que es el único que sabe medir la fila—
 * publica la matriz que lleva el dibujo a su lugar. Dibujarlo es cosa del control, en su propia capa sobre todo.
 */
import { useSyncExternalStore } from "react";

/** Dónde va el dibujo de la lupa, ya en coordenadas de la ventana: la matriz que lo lleva de su lienzo hasta ahí. */
export type LensPlace = { matrix: string };
type LensState = { open: boolean; place: LensPlace | null };

let state: LensState = { open: false, place: null };
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const read = () => state;

export function setLensOpen(open: boolean): void {
  if (state.open === open) return;
  state = { open, place: open ? state.place : null };
  tell();
}

/** El marco avisa dónde quedó; se ignora si no se movió, para no reacomodar los subítems porque sí. */
export function setLensPlace(place: LensPlace | null): void {
  if (place?.matrix === state.place?.matrix) return;
  state = { ...state, place };
  tell();
}

export const getLensState = (): LensState => state;
export const useLensState = (): LensState => useSyncExternalStore(subscribe, read, read);
