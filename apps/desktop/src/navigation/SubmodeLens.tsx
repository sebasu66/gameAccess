/**
 * El tercer nivel de la navegación: la lupa (Seba, 2026-11-19).
 *
 * El control vive dentro de la fila elegida del menú, a su derecha: una regla sutil y el subítem en uso con su
 * flechita, como dice un combo. Al abrirlo se dibuja **el dibujo de Seba** (lensShape.ts) en una capa propia dentro
 * al final de la página. Tiene que ser ahí y no dentro del menú: ese panel aísla su composición, y un
 * `backdrop-filter` ahí adentro no tiene detrás el contenido de la pantalla, así que no difumina nada (Seba,
 * 2026-11-19: «no veo ningún difuminado»). Para no tapar el menú, la capa entera **se corta en el borde de la
 * columna**: lo que queda adentro lo sigue dibujando la propia gota de la fila, que es la misma forma.
 * El marco (SceneNavigation) sólo dice dónde va, porque es el único que sabe medir la fila.
 *
 * La capa lleva, de atrás para adelante: **el difuminado**, una mancha ancha centrada en la lupa que se diluye
 * hasta desaparecer —no se recorta con la silueta, se desvanece sola (Seba, 2026-11-19)—; **el humo**, más chico y
 * oscuro, para que los subítems se lean; la silueta; y los subítems, en columna.
 * Se cierra con Escape, con un clic afuera o al elegir.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { useI18n, type TranslationKey } from "../i18n";
import { usePlus } from "../kidMode";
import { NAVIGATION, type NavigationModeId } from "./navigationTree";
import { planLocked } from "./planLocks";
import { PlanLock } from "./pieces";
import { selectNavigationTab, tabReady, useSectionTab } from "./navigationSelection";
import { setLensOpen, useLensState } from "./lensOpen";
import { LENS_EYE, LENS_FADE, LENS_FILL, LENS_GOO, LENS_RAIL } from "./lensShape";
import { SCENE_SECTION_ICONS } from "./sceneSectionIcons";

/** El difuminado y el humo, en proporción a la caja de la silueta: dónde se centran y cuánto abarcan. */
/**
 * El difuminado y el humo, en proporción a la caja de la silueta. `push` es cuánto de su propio ancho queda a la
 * derecha del borde del menú: centrados en los subítems se iban sobre el panel rosa, y lo que hay que difuminar
 * está del otro lado (Seba, 2026-11-19).
 */
const HAZE = { wide: .73, tall: 2.2, push: .5 }, SMOKE = { wide: 2.2, tall: 1.9, push: .34 };

/**
 * Dónde arranca la lista: **donde el relleno de la copa deja de ser macizo y empieza a desvanecerse** (Seba,
 * 2026-11-20). No es un número suelto: se lee del mismo degradé que pinta la forma, así que si el desvanecimiento
 * se corre, los subítems se corren con él. `SEAT_START` es el respiro que se le da antes de esa línea.
 */
const SEAT_START = -10;

/**
 * Cuánto se estira la lupa a lo ancho, tomada del ojo: el mango queda donde está y el bulbo se va más a la
 * derecha, hasta que la parte ancha cae sobre el panel central, que es donde va el menú (Seba, 2026-11-19).
 */
const LENS_SPREAD = 1.3;
/** La misma colocación, con ese estiramiento: todo lo que dibuja la lupa la usa, para que nada se descalce. */
const spreadOf = (place: string) =>
  `${place} translate(${LENS_EYE.x} 0) scale(${LENS_SPREAD} 1) translate(${-LENS_EYE.x} 0)`;

/** Un asiento sobre la guía: dónde cae y cuánto se lo ve. */
export type Seat = { x: number; y: number; show: number };

/**
 * Dónde se sienta cada subítem.
 *
 * En columna, como un menú de verdad: todos arrancan en la misma vertical y se apilan a paso parejo (Seba,
 * 2026-11-19, con la ficha de juego como referencia). El dibujo sigue mandando **cuánto espacio hay**: el tramo de
 * la guía que cae dentro de la lupa da el alto útil y su centro. Lo que no entra se desvanece sin irse, y vuelve
 * al traerlo con el desplazamiento.
 */
export function seatsOn(visible: { from: number; to: number }, path: SVGPathElement, count: number,
  left: number, pitch: number, slide: number): Seat[] {
  const screen = path.getScreenCTM();
  const at = (len: number) => {
    const point = path.getPointAtLength(len);
    return screen ? point.matrixTransform(screen) : point;
  };
  const ends = [at(visible.from), at(visible.to)];
  const top = Math.min(ends[0].y, ends[1].y), foot = Math.max(ends[0].y, ends[1].y);
  const middle = (top + foot) / 2, room = foot - top;
  return Array.from({ length: count }, (_, index) => {
    const y = middle + (index - (count - 1) / 2 - slide) * pitch;
    const out = Math.max(0, Math.abs(y - middle) - room / 2);
    return { x: left, y, show: out <= 0 ? 1 : Math.max(0, 1 - out / pitch) };
  });
}

/** El tramo de la guía que cae dentro de la silueta: lo demás existe, pero no se ve. */
export function visibleRun(path: SVGPathElement, shape: SVGPathElement, steps = 160): { from: number; to: number } {
  const total = path.getTotalLength();
  let from = -1, to = -1;
  for (let step = 0; step <= steps; step++) {
    const at = total * step / steps;
    const point = path.getPointAtLength(at);
    if (!shape.isPointInFill(new DOMPoint(point.x, point.y))) continue;
    if (from < 0) from = at;
    to = at;
  }
  return from < 0 ? { from: 0, to: total } : { from, to };
}

export default function SubmodeLens({ mode, section, onLocked }: {
  mode: NavigationModeId; section: string; onLocked: () => void;
}) {
  const { t } = useI18n();
  const plus = usePlus();
  const found = NAVIGATION.find(item => item.id === mode)?.sections.find(item => item.id === section);
  const chosen = useSectionTab(section);
  const tabs: readonly { id: string; label: TranslationKey }[] = found?.tabs ?? [];
  const [open, setOpen] = useState(false);
  /** Cuánto se corrió la lista por la guía, en asientos. */
  const [slide, setSlide] = useState(0);
  const [seats, setSeats] = useState<Seat[] | null>(null);
  /** La caja que ocupa la silueta en la ventana: de ahí salen el difuminado y el humo. */
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  /** Dónde está la fila elegida, para volver a dibujarla sobre la lupa, y dónde termina la columna. */
  const [row, setRow] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [edge, setEdge] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const rail = useRef<SVGPathElement>(null);
  const shape = useRef<SVGPathElement>(null);
  const lens = useLensState();
  const place = lens.place?.matrix;
  const spread = place ? spreadOf(place) : undefined;
  useEffect(() => { setLensOpen(open); }, [open]);
  useEffect(() => () => setLensOpen(false), []);
  useEffect(() => { setOpen(false); setSlide(0); }, [mode, section]);
  useEffect(() => { if (!open) { setSlide(0); setSeats(null); } }, [open]);

  const here = Math.max(0, tabs.findIndex(item => item.id === chosen));
  // Los asientos se miden sobre la guía ya dibujada: hace falta el camino en pantalla, no una cuenta aparte.
  useEffect(() => {
    if (!open || !place || !rail.current || !shape.current) return;
    const menu = trigger.current?.closest(".ga-scene-menu")?.getBoundingClientRect().right ?? 0;
    const pitch = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ga-lens-row-pitch")) || 40;
    // La línea donde el relleno empieza a irse, llevada a la ventana con la misma matriz que dibuja la copa.
    const screen = shape.current.getScreenCTM();
    const fade = new DOMPoint(LENS_FILL.opaqueUntil, LENS_FADE.y1);
    const start = (screen ? fade.matrixTransform(screen) : fade).x + SEAT_START;
    setSeats(seatsOn(visibleRun(rail.current, shape.current), rail.current, tabs.length, Math.max(menu + 12, start), pitch, slide));
    const rect = shape.current.getBoundingClientRect();
    setBox({ x: rect.x, y: rect.y, w: rect.width, h: rect.height });
    const seat = trigger.current?.closest("li")?.querySelector(".ga-scene-section")?.getBoundingClientRect();
    setRow(seat ? { x: seat.x, y: seat.y, w: seat.width, h: seat.height } : null);
    setEdge(menu);
  }, [open, place, tabs.length, here, slide]);

  const close = (focus = true) => { setOpen(false); if (focus) trigger.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!layer.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key, true); };
  }, [open]);

  if (!tabs.length || !found) return null;
  const label = tabs.find(item => item.id === chosen)?.label ?? tabs[0].label;
  // Las dos manchas se centran donde están los subítems, no en el medio de la silueta, que cae mucho más a la izquierda.
  const seen = (seats ?? []).filter(seat => seat.show > .3);
  const focus = seen.length ? { x: seen.reduce((sum, seat) => sum + seat.x, 0) / seen.length, y: seen.reduce((sum, seat) => sum + seat.y, 0) / seen.length } : null;
  /** Las flechas caminan los subítems; Inicio y Fin van a las puntas. */
  const walk = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const rows = [...(layer.current?.querySelectorAll<HTMLButtonElement>(".ga-lens-item") ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1
      : event.key === "ArrowDown" ? (at + 1 + rows.length) % rows.length : (at - 1 + rows.length) % rows.length;
    event.preventDefault();
    setSlide(next - here);
    rows[next]?.focus();
  };
  return <div className="ga-lens" data-open={open || undefined}>
    <span className="ga-lens-rule" aria-hidden="true" />
    <button type="button" className="ga-lens-trigger" ref={trigger} aria-haspopup="menu" aria-expanded={open}
      onClick={() => setOpen(value => !value)}>
      <span>{t(label)}</span>
      <ChevronDown aria-hidden="true" />
    </button>
    {open && place ? createPortal(
      <div className="ga-lens-layer" ref={layer} role="menu" aria-label={t(found.label)} onKeyDown={walk}
        onWheel={event => { event.preventDefault(); setSlide(value => Math.max(-here, Math.min(tabs.length - 1 - here, value + Math.sign(event.deltaY)))); }}>
        {/* De atrás hacia adelante, como pidió Seba: el humo, el vidrio templado, la forma, la guía y los ítems. */}
        {box && focus ? <>
          <div className="ga-lens-smoke" style={{ left: edge + box.h * SMOKE.wide * SMOKE.push, top: focus.y, width: box.h * SMOKE.wide, height: box.h * SMOKE.tall }} />
          <div className="ga-lens-haze" style={{ left: edge + box.w * HAZE.wide * HAZE.push, top: focus.y, width: box.w * HAZE.wide, height: box.h * HAZE.tall }} />
        </> : null}
        <svg className="ga-lens-art" aria-hidden="true">
          <defs>
            {/* El relleno es el que dibujó Seba: su color, su degradé y sus coordenadas, llevados con la misma matriz. */}
            {/* SIN `gradientTransform`. `userSpaceOnUse` se resuelve en el espacio del camino que lo usa, y ese
                camino YA lleva `spread`: ponérselo acá también lo aplicaba dos veces y mandaba el desvanecido
                fuera de la forma, así que el extremo derecho nunca se abría (Seba, 2026-11-20: «no cambió nada»).
                Es el mismo error que tenía el recorte de la guía. */}
            <linearGradient id="ga-lens-fill" gradientUnits="userSpaceOnUse"
              x1={LENS_FILL.opaqueUntil} y1={LENS_FADE.y1} x2={LENS_FILL.goneAt} y2={LENS_FADE.y2}>
              <stop offset="0" stopColor="var(--ga-lens-body)" stopOpacity="1" />
              <stop offset="1" stopColor="var(--ga-lens-body)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path className="ga-lens-shape" d={LENS_GOO} transform={spread} fill="url(#ga-lens-fill)" />
        </svg>
        {/* El riel ya no se dibuja —la línea blanca se va (Seba, 2026-11-19)—, pero sigue midiendo el alto útil. */}
        <svg className="ga-lens-measure" aria-hidden="true">
          <path ref={rail} d={LENS_RAIL} transform={spread} />
          <path ref={shape} d={LENS_GOO} transform={spread} />
        </svg>
        {/* La fila elegida se redibuja acá, sobre la lupa: es lo único que no puede quedar tapado (Seba, 2026-11-19).
            La de abajo se apaga mientras tanto, para que no se vea doble. El subítem en uso NO se repite acá: un
            combo abierto no muestra a la vez el valor elegido y la lista de valores (Seba, 2026-11-19). */}
        {row ? <div className="ga-lens-row" style={{ left: row.x, top: row.y, width: row.w, height: row.h }}>
          <span className="ga-scene-section-icon" aria-hidden="true">{SCENE_SECTION_ICONS[section]}</span>
          <span className="ga-scene-section-copy"><strong>{t(found.label)}</strong></span>
        </div> : null}
        {(seats ?? []).map((seat, index) => {
          const item = tabs[index];
          const locked = planLocked(plus, section, item.id);
          const mark = !locked && item.id === chosen;
          return <button key={item.id} type="button" className="ga-lens-item" role="menuitemradio" aria-checked={mark}
            style={{ left: `${seat.x}px`, top: `${seat.y}px`, opacity: seat.show, pointerEvents: seat.show < .2 ? "none" : undefined }}
            disabled={!locked && !tabReady(section, item.id)}
            onClick={() => {
              if (locked) { onLocked(); return; }
              selectNavigationTab(mode, section, item.id);
              close();
            }}>
            <span>{t(item.label)}</span>
            {locked ? <PlanLock /> : null}
          </button>;
        })}
      </div>, document.body) : null}
  </div>;
}
