import { ChevronDown, ChevronUp, Pencil, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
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

/** A tab that folds a part of the screen and brings it back: the pencil's shape, with its words always in sight. */
export function GaFoldTab({ open, label, onToggle }: { open: boolean; label: string; onToggle: () => void }) {
  return <button type="button" className="ga-edit-toggle is-labeled" aria-expanded={open} onClick={onToggle}>
    {open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}<span>{label}</span>
  </button>;
}

export function GaEditToggle({ editing, onToggle, hint }: { editing: boolean; onToggle: () => void; /** Qué se puede hacer en este modo (el título del botón). */ hint?: ReactNode }) {
  const { t } = useI18n();
  const target = useSlot();
  // Una pantalla que sigue montada pero oculta (la Tienda detrás del Inicio) no pone su lápiz: solo el de la que se ve.
  const mark = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const host = mark.current?.parentElement;
    if (!host) return;
    // Oculta con display:none (sin cajas) o con visibility:hidden (la sala de la Tienda detrás del Inicio).
    const look = () => setShown(host.getClientRects().length > 0 && getComputedStyle(host).visibility === "visible");
    look();
    const observer = new ResizeObserver(look);
    observer.observe(host);
    // La visibilidad cambia por clases o estilos de un ancestro, sin cambiar el tamaño: se mira de nuevo cuando cambian.
    const mutations = new MutationObserver(look);
    for (let node: HTMLElement | null = host; node; node = node.parentElement) mutations.observe(node, { attributes: true, attributeFilter: ["class", "style", "hidden"] });
    return () => { observer.disconnect(); mutations.disconnect(); };
  }, []);
  // Solo el lápiz; al señalarlo se despliega «Editar estilo…». Mientras se edita, el mismo lugar cancela (lo que se guarda va en el diálogo).
  const label = t(editing ? "editCancel" : "editLabel");
  const button = <button type="button" className="ga-edit-toggle" aria-pressed={editing} aria-label={label} title={typeof hint === "string" ? hint : label} onClick={onToggle}>
    {editing ? <X aria-hidden="true" /> : <Pencil aria-hidden="true" />}<span>{label}</span>
  </button>;
  const marker = <span ref={mark} className="ga-edit-mark" aria-hidden="true" />;
  if (!shown) return marker;
  return <>{marker}{target ? createPortal(<><i className="ga-edit-sep" aria-hidden="true" />{button}</>, target) : button}</>;
}
