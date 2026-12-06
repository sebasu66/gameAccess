import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent, type ReactNode, type WheelEvent } from "react";
import GaFloat from "./FloatPanel";
import { GaPropColor, GaPropGroup } from "./Props";
import { Check, ImagePlus, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { GaEditToggle } from "./EditToggle";
import "@fontsource/archivo-black/400.css";
import { useI18n } from "../../i18n";
import { GaButton } from "./Buttons";
import { inkFor } from "../../navigation/sceneLook";
import { ArrowLeft } from "lucide-react";
import { imageToDataUrl, resetSlantArt, restoreSlant, setSlantArt, setSlantBackground, snapshotSlant, useSlantArt, useSlantBackground, type SlantSnapshot } from "./slantArt";
import { gsap, useGSAP } from "../../motion/gsap";
import "./slant-index.css";

/** Un color del sabor (`#rrggbb`) leído de la portada, para ofrecerlo en el selector antes de que la persona elija el suyo. */
const cssColor = (el: HTMLElement | null, name: string) => {
  const value = el ? getComputedStyle(el).getPropertyValue(name).trim() : "";
  return /^#[0-9a-f]{6}$/i.test(value) ? value : "#c3c4c6";
};

export interface GaSlantItem {
  id: string;
  title: string;
  /** Una línea sobre la sección: aparece al señalar su franja. */
  text: string;
  /** Su foto; sin ella, la franja muestra su dibujo en grande. */
  art?: string;
  /** Dónde está el personaje en `art` (`object-position`, «x% y%»): la franja cerrada encuadra ahí; abierta, la foto se ancla a la derecha. */
  artFocus?: string;
  /** Cómo viene acomodada la foto de fábrica (corrimiento y zoom); lo que la persona mueva con el lápiz vale más. */
  artPlace?: { dx: number; dy: number; zoom: number };
  /** El color de la sección (de la paleta de la aplicación): da el fondo del texto de arriba de su franja. */
  tint?: string;
  icon: ReactNode;
  /** El ancho de la columna de lo que lleva: un formulario, un texto para leer o cosas lado a lado. */
  size?: "narrow" | "regular" | "wide";
  content: ReactNode;
}

/**
 * Una portada de franjas diagonales (docs/GUI_DESIGN.md §4.59, referencia de Seba, 2026-11-30): la presentación en el
 * papel de arriba a la izquierda y, cruzándolo, una franja numerada por sección. Las fotos van en grises y la señalada
 * toma color. **Nada se abre encima:** la franja elegida se ensancha y muestra su contenido adentro, y las demás
 * quedan angostas a los lados para pasar de una a otra. Se vuelve a la portada con «Volver» (arriba del contenido), con Escape o eligiendo otra franja: no es un diálogo, así que no lleva cruz de cerrar.
 */
export function GaSlantIndex({ intro, badge, items, open, onOpen, artKey, paper: paperDefault }: {
  intro: ReactNode; /** Una marca suelta en la esquina de abajo a la derecha (el logo). */ badge?: ReactNode; items: readonly GaSlantItem[]; open: string | null; onOpen: (id: string | null) => void;
  /** Con nombre, la portada lleva un lápiz para cambiar y acomodar las fotos de sus franjas; se guardan bajo ese nombre. */
  artKey?: string;
  /** El color del fondo cuando la persona no eligió uno propio (la portada de una colección usa el de la paleta). */
  paper?: { from: string; to: string };
}) {
  const { t } = useI18n();
  const edits = useSlantArt();
  const paper = useSlantBackground(artKey) ?? paperDefault;
  const [editing, setEditing] = useState(false);
  const drag = useRef<{ key: string; x: number; y: number; dx: number; dy: number } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const target = useRef("");
  const editable = Boolean(artKey) && open === null;
  const editKey = (id: string) => `${artKey}:${id}`;
  const placed = (key: string) => edits[key] ?? items.find(item => editKey(item.id) === key)?.artPlace;
  const replace = (key: string, file: File | undefined) => {
    if (file?.type.startsWith("image/")) void imageToDataUrl(file).then(src => setSlantArt(key, { src, dx: 0, dy: 0, zoom: 1 })).catch(() => undefined);
  };
  const press = (event: PointerEvent<HTMLButtonElement>, key: string) => {
    if (!editing) return;
    const edit = placed(key);
    drag.current = { key, x: event.clientX, y: event.clientY, dx: edit?.dx ?? 0, dy: edit?.dy ?? 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    // El reflejo de la superficie sigue al puntero (CSS lee --ga-glare-x / --ga-glare-y, como en las cartas de los juegos).
    const at = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--ga-glare-x", `${Math.round((event.clientX - at.left) / at.width * 100)}%`);
    event.currentTarget.style.setProperty("--ga-glare-y", `${Math.round((event.clientY - at.top) / at.height * 100)}%`);
    const now = drag.current, box = root.current;
    if (!now || !box) return;
    setSlantArt(now.key, { dx: now.dx + (event.clientX - now.x) / box.clientWidth * 100, dy: now.dy + (event.clientY - now.y) / box.clientHeight * 100, zoom: placed(now.key)?.zoom ?? 1 }, false);
  };
  const release = () => { if (drag.current) { setSlantArt(drag.current.key, {}); drag.current = null; } };
  const zoomBy = (key: string, step: number) => setSlantArt(key, { dx: placed(key)?.dx ?? 0, dy: placed(key)?.dy ?? 0, zoom: Math.min(4, Math.max(.3, (placed(key)?.zoom ?? 1) * step)) });
  const wheel = (event: WheelEvent<HTMLButtonElement>, key: string) => { if (editing) zoomBy(key, Math.exp(-event.deltaY * .002)); };
  const drop = (event: DragEvent<HTMLButtonElement>, key: string) => {
    if (!editing) return;
    event.preventDefault();
    replace(key, event.dataTransfer.files[0]);
  };
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const shown = items.findIndex(item => item.id === open);
  const last = useRef<string | null>(null);
  // Editing: what is touched shows at once; «Guardar» keeps it, «Cancelar» (or leaving, or the pencil again) puts back what was there.
  const before = useRef<SlantSnapshot | null>(null);
  const startEdit = () => { before.current = snapshotSlant(); setEditing(true); };
  const saveEdit = () => { before.current = null; setEditing(false); };
  const cancelEdit = () => { if (before.current) restoreSlant(before.current); before.current = null; setEditing(false); };
  useEffect(() => { if (!editable && editing) cancelEdit(); }, [editable]); // eslint-disable-line react-hooks/exhaustive-deps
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

  // Las molduras son trazos SVG: se miden con las medidas de la portada (las mismas del recorte de las franjas) y se redibujan si cambia el tamaño.
  const [trim, setTrim] = useState<{ w: number; h: number; paths: string[]; hatch: [number, number, number, number][] } | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      const probe = document.createElement("i");
      probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;height:0";
      el.appendChild(probe);
      const px = (value: string) => { probe.style.width = value; return probe.getBoundingClientRect().width; };
      const w = el.clientWidth, h = el.clientHeight;
      const m = { start: px("var(--ga-slant-start)"), over: px("var(--ga-slant-over)"), gap: px("var(--ga-slant-gap)"), end: px("var(--ga-slant-end)"), lean: px("min(var(--ga-slant-rise), var(--ga-slant-run))"), top: px("var(--ga-slant-top)"), bottom: px("var(--ga-slant-bottom)"), d1: px("var(--ga-trim-gap-1)"), d2: px("var(--ga-trim-gap-2)"), pad: px("var(--ga-space-4)"), hatch: px("var(--ga-trim-hatch-h)"), hatchAt: px("38cqh") };
      probe.remove();
      const shape = (x: number) => `M${x + m.lean} 0V${m.top}L${x} ${m.bottom}V${h}`;
      const left = (d: number) => m.start + m.over + m.gap / 2 - d;
      const right = (d: number) => w - m.end - m.gap / 2 - m.lean + d;
      const end2 = m.end - m.d2;
      // La rejilla de respiración: unas rendijas inclinadas, apiladas, en la parte angosta de cada panel (abajo a la izquierda y, del lado opuesto, arriba a la derecha).
      const rows: [number, number, number, number][] = [];
      const step = Math.max(6, m.hatch / 3), length = m.hatch * 4.5;
      /** Rejas verticales y rectas: de `x0` a `x1`, de arriba abajo, `length` de largo desde `y0`. */
      const slats = (x0: number, x1: number, y0: number) => { for (let x = x0; x <= x1; x += step) rows.push([x, y0, x, y0 + length]); };
      slats(m.pad, left(m.d2) - m.pad, h - 2 * m.pad - length);
      slats(w - end2 + m.pad, w - m.pad, 2 * m.pad);
      setTrim({ w, h, paths: [shape(left(m.d1)), shape(left(m.d2)), shape(right(m.d1)), shape(right(m.d2))], hatch: rows });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Todo lo que es dibujo se traza al cargar la portada, como el bosquejo del portón: cada línea de principio a fin, en el orden de sus nodos.
  const drawn = useRef(false);
  useGSAP(() => {
    const el = root.current;
    if (!el || !trim || drawn.current) return;
    drawn.current = true;
    const strokes = el.querySelectorAll<SVGGeometryElement>(".ga-slant-trim path, .ga-slant-trim line");
    const lines = el.querySelectorAll<SVGLineElement>(".ga-slant-grid line");
    const tl = gsap.timeline({ delay: 0.4, defaults: { ease: "power1.inOut" } });
    tl.fromTo(strokes, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.8, stagger: { amount: 0.5 }, clearProps: "strokeDasharray,strokeDashoffset" }, 0);
    // Se traza una sola vez y sin foco no se corta a medias: termina y queda a la vista.
    tl.fromTo(lines, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.8, stagger: { amount: 0.6, from: "end" }, clearProps: "strokeDasharray,strokeDashoffset" }, 0.2);
  }, { scope: root, dependencies: [trim !== null] });

  return <div ref={root} className="ga-slant" data-open={shown >= 0 || undefined} data-editing={editing || undefined} data-ink={paper ? inkFor(paper) : undefined} style={{ "--ga-slant-count": items.length, "--ga-slant-bg-from": paper?.from, "--ga-slant-bg-to": paper?.to } as CSSProperties}>
    {/* Las molduras: líneas finas que acompañan el contorno de las franjas (las de la punta de cada lado) y un rayado, como los paneles de un equipo. */}
    {trim ? <svg className="ga-slant-trim" viewBox={`0 0 ${trim.w} ${trim.h}`} aria-hidden="true">
      {trim.paths.map((d, n) => <path key={n} d={d} pathLength={1} data-soft={n % 2 ? "" : undefined} />)}
      {trim.hatch.map(([x1, y1, x2, y2], n) => <line key={n} x1={x1} y1={y1} x2={x2} y2={y2} pathLength={1} />)}
    </svg> : null}
    <header className="ga-slant-intro">{intro}</header>
    {badge ? <svg className="ga-slant-grid" viewBox="0 0 300 500" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 4 }, (_, n) => <line key={`v${n}`} x1={n * 100} y1="0" x2={n * 100} y2="500" pathLength={1} />)}
      {Array.from({ length: 6 }, (_, n) => <line key={`h${n}`} x1="0" y1={n * 100} x2="300" y2={n * 100} pathLength={1} />)}
    </svg> : null}
    {badge ? <div className="ga-slant-badge" aria-hidden="true">{badge}</div> : null}
    {editable ? <div className="ga-slant-editbar">
      <GaEditToggle editing={editing} hint={t(editing ? "slantEditHint" : "slantEdit")} onToggle={() => (editing ? cancelEdit() : startEdit())} />
      {editing ? <GaFloat id="slant-edit" variant="inspector" title={t("slantBackground")} lead={t("slantEditHint")} onClose={cancelEdit}
        foot={<>
          <GaButton onClick={cancelEdit}>{t("editCancel")}</GaButton>
          <GaButton variant="primary" icon={<Check size={16} aria-hidden="true" />} onClick={saveEdit}>{t("editSave")}</GaButton>
        </>}>
        <GaPropGroup title={t("slantBackground")}>
          {(["from", "to"] as const).map(side => <GaPropColor key={side} label={`${t("slantBackground")} (${side === "from" ? 1 : 2})`}
            value={paper?.[side] ?? cssColor(root.current, side === "from" ? "--ga-slant-paper" : "--ga-slant-paper-deep")}
            onChange={value => setSlantBackground(artKey!, { from: paper?.from ?? cssColor(root.current, "--ga-slant-paper"), to: paper?.to ?? cssColor(root.current, "--ga-slant-paper-deep"), [side]: value })} />)}
          {paper ? <GaButton icon={<RotateCcw size={18} aria-hidden="true" />} aria-label={t("slantBackgroundReset")} title={t("slantBackgroundReset")} onClick={() => setSlantBackground(artKey!, null)} /> : null}
        </GaPropGroup>
      </GaFloat> : null}
      <input ref={picker} type="file" accept="image/*" hidden onChange={event => { replace(target.current, event.target.files?.[0]); event.target.value = ""; }} />
    </div> : null}
    <ul className="ga-slant-list">
      {items.map((item, index) => {
        const on = index === shown;
        const number = String(index + 1).padStart(2, "0");
        const key = editKey(item.id);
        const mine = artKey ? edits[key] : undefined;
        const edit = artKey ? placed(key) : undefined;
        const art = mine?.src ?? item.art;
        return <li key={item.id} className="ga-slant-item" data-section={item.id} data-open={on || undefined}
          style={{ "--ga-slant-i": index, "--ga-slant-art-x": item.artFocus ?? "50% 50%", "--ga-slant-art-dx": `${edit?.dx ?? 0}cqw`, "--ga-slant-art-dy": `${edit?.dy ?? 0}cqh`, "--ga-slant-art-zoom": edit?.zoom ?? 1, "--ga-slant-after": shown >= 0 && index > shown ? 1 : 0, "--ga-slant-tint": item.tint } as CSSProperties}>
          {/* La sombra va en la capa: puesta en el botón, su propio recorte se la comería. */}
          <span className="ga-slant-layer">
            <button type="button" className="ga-slant-shape" data-art={art ? true : undefined} aria-expanded={on} tabIndex={on ? -1 : undefined}
              aria-label={item.title} aria-describedby={`${id}-${item.id}`} onClick={() => { if (!editing) onOpen(item.id); }}
              onPointerDown={event => press(event, key)} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
              onWheel={event => wheel(event, key)} onDragOver={event => { if (editing) event.preventDefault(); }} onDrop={event => drop(event, key)}>
              {art ? <span className="ga-slant-art"><img className="ga-slant-pic" src={art} alt="" draggable={false} /></span> : null}
              <span className="ga-slant-shade" />
              <span className="ga-slant-edge" aria-hidden="true" />
              {/* Los rótulos son parte de la capa: la anterior los tapa donde la pisa y terminan donde ella termina.
                  Al abrirla se corren abajo a la derecha y hacen de título de la sección. */}
              <span className="ga-slant-label">
                {/* El icono de la sección ocupa el lugar del número; sin icono, el número. */}
                {/* Cerrada, el icono y el nombre forman un bloque en grilla al pie de la franja; la descripción va arriba, a su propia altura. */}
                <span className="ga-slant-card">
                  <span className="ga-slant-number" aria-hidden="true">{item.icon ?? number}</span>
                  <span className="ga-slant-title" aria-hidden="true">{item.title}</span>
                </span>
                <span className="ga-slant-note" id={`${id}-${item.id}`}>{item.text}</span>
              </span>
            </button>
          </span>
          {editing ? <span className="ga-slant-tools">
            <GaButton icon={<ImagePlus size={18} aria-hidden="true" />} aria-label={t("slantChangeImage")} title={t("slantChangeImage")} onClick={() => { target.current = key; picker.current?.click(); }} />
            <GaButton icon={<ZoomOut size={18} aria-hidden="true" />} aria-label={t("slantZoomOut")} title={t("slantZoomOut")} onClick={() => zoomBy(key, 1 / 1.15)} />
            <GaButton icon={<ZoomIn size={18} aria-hidden="true" />} aria-label={t("slantZoomIn")} title={t("slantZoomIn")} onClick={() => zoomBy(key, 1.15)} />
            {mine ? <GaButton icon={<RotateCcw size={18} aria-hidden="true" />} aria-label={t("slantResetImage")} title={t("slantResetImage")} onClick={() => resetSlantArt(key)} /> : null}
          </span> : null}
          {on ? <section ref={panel} className="ga-slant-panel" data-size={item.size ?? "regular"} aria-labelledby={`${id}-heading`} tabIndex={-1}>
            <h2 className="ga-visually-hidden" id={`${id}-heading`}>{item.title}</h2>
            {/* Esto no es un diálogo sino una página dentro de la portada: se vuelve a ella con «Volver», no con una cruz. */}
            <GaButton className="ga-slant-back" icon={<ArrowLeft size={18} aria-hidden="true" />} onClick={() => onOpen(null)}>{t("back")}</GaButton>
            <div className="ga-slant-body"><div className="ga-slant-content ga-stack">{item.content}</div></div>
          </section> : null}
        </li>;
      })}
    </ul>
  </div>;
}
