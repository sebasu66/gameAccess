/**
 * El lugar que la columna de avisos de arriba a la derecha (ActivityToasts.tsx) le deja al aviso que pide algo
 * (notice/GaNotice.tsx): así los dos se ven en un solo lugar y nunca uno encima del otro. Sin columna montada (la
 * pantalla de un chico) no hay lugar y el aviso se acomoda solo.
 */
import { useSyncExternalStore } from "react";

let slot: HTMLElement | null = null;
const listeners = new Set<() => void>();

export function setToastSlot(element: HTMLElement | null): void {
  if (slot === element) return;
  slot = element;
  listeners.forEach(listener => listener());
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useToastSlot = () => useSyncExternalStore(subscribe, () => slot, () => null);
