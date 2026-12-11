import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n";
import { GaClose } from "./Buttons";
import "./float-panel.css";

/**
 * Un panel chico que **flota sobre la pantalla y se puede mover** (Seba, 2026-11-27).
 *
 * No es un diálogo: **no tapa ni bloquea**. No lleva el humo de `GaSmoke` ni oscurece lo de atrás, no atrapa el
 * foco y no se pone en el medio; se agarra de su barra y se lleva a donde no moleste, justamente para seguir
 * mirando y tocando lo que hay detrás. Es la pieza para un trabajo que se hace sobre el contenido —el primero es
 * cambiar una colección, donde los juegos se eligen tocándolos en la grilla—.
 *
 * Dónde quedó se recuerda por panel (`id`), porque moverlo cada vez al mismo rincón sería trabajo del jugador.
 * La ventana de propiedades además **se ensancha** desde su borde derecho, y su ancho también se recuerda.
 */
export interface GaFloatProps {
  /** Con qué nombre se recuerda dónde lo dejaron. */
  id: string;
  title: string;
  /** Qué se hace acá, en una línea. */
  lead?: ReactNode;
  children: ReactNode;
  /** Los botones, abajo de todo. */
  foot?: ReactNode;
  /** Una clase para el panel entero, cuando una pieza necesita otro ancho o su propio relleno. */
  className?: string;
  /** `inspector`: la ventana utilitaria de propiedades (inspector.css), con estilo propio y claro. */
  variant?: "inspector";
  onClose: () => void;
  /** Its buttons already say how to leave (Cancel): no cross. Escape still calls `onClose`. */
  noClose?: boolean;
  /** Dónde ponerlo cuando cambia lo que se está haciendo (al lado de la parte que se edita); moverlo a mano sigue mandando entre un cambio y otro. */
  place?: { x: number; y: number };
}

interface Spot { x: number; y: number }
const SPOT_KEY = (id: string) => `gameaccess:float:${id}`;
const readSpot = (id: string): Spot | null => {
  try {
    const raw = JSON.parse(localStorage.getItem(SPOT_KEY(id)) ?? "null");
    return raw && typeof raw.x === "number" && typeof raw.y === "number" ? raw : null;
  } catch { return null; }
};

const WIDTH_KEY = (id: string) => `gameaccess:float-width:${id}`;
const readWidth = (id: string): number | null => {
  try { return Number(localStorage.getItem(WIDTH_KEY(id))) || null; } catch { return null; }
};
const MIN_WIDTH = 300;

/** Que no se vaya de la ventana: siempre queda agarrable. */
const EDGE = 8;
const inside = (spot: Spot, panel: HTMLElement | null): Spot => {
  const width = panel?.offsetWidth ?? 0, height = panel?.offsetHeight ?? 0;
  return {
    x: Math.max(EDGE, Math.min(spot.x, window.innerWidth - width - EDGE)),
    y: Math.max(EDGE, Math.min(spot.y, window.innerHeight - height - EDGE)),
  };
};

/** The shell of the visual editor window: a thin light edge around the content (outside it), with two corners cut (inspector.css). */
export function GaInspectorFrame({ children }: { children: ReactNode }) {
  return <div className="ga-insp-frame"><div className="ga-insp-sheet">{children}</div></div>;
}

export default function GaFloat({ id, title, lead, children, foot, className, variant, onClose, place, noClose }: GaFloatProps) {
  const { t } = useI18n();
  const panel = useRef<HTMLElement>(null);
  const [spot, setSpot] = useState<Spot | null>(() => readSpot(id));
  const grab = useRef<Spot | null>(null);
  const resizable = variant === "inspector";
  const [width, setWidth] = useState<number | null>(() => (resizable ? readWidth(id) : null));
  const keepWidth = (next: number | null) => {
    setWidth(next);
    try { if (next) localStorage.setItem(WIDTH_KEY(id), String(next)); else localStorage.removeItem(WIDTH_KEY(id)); } catch { /* esta sesión nomás */ }
  };
  const widen = (wanted: number) => {
    const left = panel.current?.getBoundingClientRect().left ?? 0;
    keepWidth(Math.round(Math.max(MIN_WIDTH, Math.min(wanted, window.innerWidth - left - EDGE))));
  };

  // Sin lugar recordado, arranca abajo a la izquierda del contenido, que es de donde sale el trabajo.
  useEffect(() => {
    if (spot || !panel.current) return;
    setSpot(inside({ x: Math.round(window.innerWidth * .12), y: Math.round(window.innerHeight * .28) }, panel.current));
  }, [spot]);
  // Con un lugar pedido, va ahí cada vez que ese lugar cambia (y no se recuerda: no es donde lo dejó el jugador).
  useEffect(() => { if (place) setSpot(inside(place, panel.current)); }, [place?.x, place?.y]);
  // Si la ventana cambia de tamaño, el panel vuelve adentro.
  useEffect(() => {
    const fit = () => setSpot(current => (current ? inside(current, panel.current) : current));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  // Si lo de adentro crece (un elemento elegido trae más controles), el panel también vuelve adentro.
  useEffect(() => {
    const node = panel.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => setSpot(current => {
      if (!current) return current;
      const next = inside(current, node);
      return next.x === current.x && next.y === current.y ? current : next;
    }));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  // Escape lo cierra, como cualquier cosa que se abre. No se captura el evento: lo de atrás sigue vivo.
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") close.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const start = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    // El botón de cerrar vive en la barra: si la barra captura el puntero, el clic nunca le llega.
    if (event.button !== 0 || !panel.current || (event.target as Element).closest("button")) return;
    const box = panel.current.getBoundingClientRect();
    grab.current = { x: event.clientX - box.left, y: event.clientY - box.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);
  const move = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const held = grab.current;
    if (!held) return;
    setSpot(inside({ x: event.clientX - held.x, y: event.clientY - held.y }, panel.current));
  }, []);
  const drop = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (!grab.current) return;
    grab.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    setSpot(current => {
      if (current) { try { localStorage.setItem(SPOT_KEY(id), JSON.stringify(current)); } catch { /* esta sesión nomás */ } }
      return current;
    });
  }, [id]);

  const parts = <>
      <header className="ga-float-bar" onPointerDown={start} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
        <span className="ga-float-title">{title}</span>
        {noClose ? null : <GaClose small label={t("close")} onClick={onClose} />}
      </header>
      {lead ? <p className="ga-float-lead">{lead}</p> : null}
      <div className="ga-float-body">{children}</div>
      {foot ? <footer className="ga-float-foot">{foot}</footer> : null}
  </>;
  return createPortal(
    <section ref={panel} className={["ga-float", variant === "inspector" ? "ga-inspector" : "", className ?? ""].filter(Boolean).join(" ")} role="dialog" aria-label={title}
      style={{ ...(spot ? { left: `${spot.x}px`, top: `${spot.y}px` } : { visibility: "hidden" }), ...(width ? { width: `${width}px` } : null) }}>
      {variant === "inspector" ? <GaInspectorFrame>{parts}</GaInspectorFrame> : parts}
      {resizable ? <div className="ga-float-resize" role="separator" aria-orientation="vertical" aria-label={t("floatResize")} title={t("floatResize")} tabIndex={0}
        onPointerDown={event => { if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) widen(event.clientX - (panel.current?.getBoundingClientRect().left ?? 0)); }}
        onDoubleClick={() => keepWidth(null)}
        onKeyDown={event => {
          const step = event.key === "ArrowRight" ? 24 : event.key === "ArrowLeft" ? -24 : 0;
          if (!step) return;
          event.preventDefault(); event.stopPropagation(); widen((panel.current?.offsetWidth ?? MIN_WIDTH) + step);
        }} /> : null}
    </section>,
    document.body,
  );
}
