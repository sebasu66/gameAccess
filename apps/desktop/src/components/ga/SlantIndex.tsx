import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { useI18n } from "../../i18n";
import { GaClose } from "./Buttons";
import "./slant-index.css";

export interface GaSlantItem {
  id: string;
  title: string;
  /** Una línea sobre la sección: aparece al señalar su franja. */
  text: string;
  /** Su foto; sin ella, la franja muestra su dibujo en grande. */
  art?: string;
  icon: ReactNode;
  /** El ancho de la columna de lo que lleva: un formulario, un texto para leer o cosas lado a lado. */
  size?: "narrow" | "regular" | "wide";
  content: ReactNode;
}

/**
 * Una portada de franjas diagonales (docs/GUI_DESIGN.md §4.59, referencia de Seba, 2026-11-30): la presentación en el
 * papel de arriba a la izquierda y, cruzándolo, una franja numerada por sección. Las fotos van en grises y la señalada
 * toma color. **Nada se abre encima:** la franja elegida se ensancha y muestra su contenido adentro, y las demás
 * quedan angostas a los lados para pasar de una a otra. Se cierra con su botón o con Escape.
 */
export function GaSlantIndex({ intro, items, open, onOpen }: {
  intro: ReactNode; items: readonly GaSlantItem[]; open: string | null; onOpen: (id: string | null) => void;
}) {
  const { t } = useI18n();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const shown = items.findIndex(item => item.id === open);
  const last = useRef<string | null>(null);
  const change = useRef(onOpen); change.current = onOpen;

  // Al abrir, el foco pasa al contenido; al cerrar, vuelve a la franja de la que se vino.
  useEffect(() => {
    if (open) panel.current?.focus({ preventScroll: true });
    else if (last.current) root.current?.querySelector<HTMLElement>(`[data-section="${last.current}"] button.ga-slant-shape`)?.focus({ preventScroll: true });
    last.current = open;
  }, [open]);
  // Escape vuelve a la portada, salvo que lo use un diálogo abierto desde el contenido.
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      change.current(null);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  return <div ref={root} className="ga-slant" data-open={shown >= 0 || undefined} style={{ "--ga-slant-count": items.length } as CSSProperties}>
    <header className="ga-slant-intro">{intro}</header>
    <ul className="ga-slant-list">
      {items.map((item, index) => {
        const on = index === shown;
        const number = String(index + 1).padStart(2, "0");
        return <li key={item.id} className="ga-slant-item" data-section={item.id} data-open={on || undefined}
          style={{ "--ga-slant-i": index, "--ga-slant-after": shown >= 0 && index > shown ? 1 : 0 } as CSSProperties}>
          {/* La sombra va en la capa: puesta en el botón, su propio recorte se la comería. */}
          <span className="ga-slant-layer">
            <button type="button" className="ga-slant-shape" data-art={item.art ? true : undefined} aria-expanded={on} tabIndex={on ? -1 : undefined}
              aria-label={item.title} aria-describedby={`${id}-${item.id}`} onClick={() => onOpen(item.id)}>
              {item.art ? <img className="ga-slant-art" src={item.art} alt="" draggable={false} /> : <span className="ga-slant-ghost" aria-hidden="true">{item.icon}</span>}
              <span className="ga-slant-shade" />
              <span className="ga-slant-edge" aria-hidden="true" />
              {/* Los rótulos son parte de la capa: la anterior los tapa donde la pisa y terminan donde ella termina.
                  Al abrirla se corren abajo a la derecha y hacen de título de la sección. */}
              <span className="ga-slant-label">
                <span className="ga-slant-number" aria-hidden="true">{number}</span>
                <span className="ga-slant-title" aria-hidden="true">{item.title}</span>
                <span className="ga-slant-note" id={`${id}-${item.id}`}>{item.text}</span>
              </span>
            </button>
          </span>
          {on ? <section ref={panel} className="ga-slant-panel" data-size={item.size ?? "regular"} aria-labelledby={`${id}-heading`} tabIndex={-1}>
            <header className="ga-slant-head">
              <h2 className="ga-visually-hidden" id={`${id}-heading`}>{item.title}</h2>
              <GaClose label={t("close")} onClick={() => onOpen(null)} />
            </header>
            <div className="ga-slant-body"><div className="ga-slant-content ga-stack">{item.content}</div></div>
          </section> : null}
        </li>;
      })}
    </ul>
  </div>;
}
