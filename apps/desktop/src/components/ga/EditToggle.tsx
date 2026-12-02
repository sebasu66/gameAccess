import { Pencil, X } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n";
import "./edit-toggle.css";

/**
 * **El lápiz de editar, siempre en el mismo lugar** (Seba, 2026-12-02): al costado del camino de la cabecera, después
 * de una raya, con «Editar» y el lápiz. Cualquier pantalla que se pueda acomodar lo pone con `GaEditToggle` y aparece ahí
 * (la portada, la grilla de Jugar…); `onToggle` abre la edición y, mientras se edita, la cancela, sin que cada una invente su rincón. Quien muestra el camino (SceneContentTitle)
 * pone el lugar con `editSlotRef`; sin él, el botón se dibuja donde se lo pidió.
 */
let slot: HTMLElement | null = null;
const listeners = new Set<() => void>();
export const editSlotRef = (element: HTMLElement | null) => { slot = element; listeners.forEach(listener => listener()); };
const useSlot = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => slot, () => null);

export function GaEditToggle({ editing, onToggle, hint }: { editing: boolean; onToggle: () => void; /** Qué se puede hacer en este modo (el título del botón). */ hint?: ReactNode }) {
  const { t } = useI18n();
  const target = useSlot();
  // Solo el lápiz; al señalarlo se despliega «Editar estilo…». Mientras se edita, el mismo lugar cancela (lo que se guarda va en el diálogo).
  const label = t(editing ? "editCancel" : "editLabel");
  const button = <button type="button" className="ga-edit-toggle" aria-pressed={editing} aria-label={label} title={typeof hint === "string" ? hint : label} onClick={onToggle}>
    {editing ? <X aria-hidden="true" /> : <Pencil aria-hidden="true" />}<span>{label}</span>
  </button>;
  return target ? createPortal(<><i className="ga-edit-sep" aria-hidden="true" />{button}</>, target) : button;
}
