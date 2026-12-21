import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./crumbs.css";

/**
 * **Una nota al costado del camino** (Seba, 2026-12-15): en la misma fila del camino de la cabecera, después de una raya,
 * con la misma letra. Dice de qué es lo que se ve (por ejemplo «Sugerencia personalizada · Creada el… · Wasteland 3»).
 * Quien muestra el camino (SceneContentTitle) pone el lugar con `crumbNoteSlotRef`; sin él, la nota no se dibuja.
 */
let slot: HTMLElement | null = null;
const listeners = new Set<() => void>();
export const crumbNoteSlotRef = (element: HTMLElement | null) => { slot = element; listeners.forEach(listener => listener()); };
const useSlot = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => slot, () => null);

export default function GaCrumbNote({ children }: { children: ReactNode }) {
  const target = useSlot();
  return target ? createPortal(<><i className="ga-edit-sep" aria-hidden="true" /><span className="ga-crumb-note">{children}</span></>, target) : null;
}
