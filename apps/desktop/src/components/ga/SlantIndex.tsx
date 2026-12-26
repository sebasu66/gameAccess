import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent, type ReactNode, type WheelEvent } from "react";
import GaInspector from "./Inspector";
import { GaPropColor, GaPropGroup, GaPropSlider } from "./Props";
import { Check, Image as ImageIcon, ImagePlus, PanelsTopLeft, RotateCcw } from "lucide-react";
import { GaEditToggle } from "./EditToggle";
import "@fontsource/archivo-black/400.css";
import { useI18n } from "../../i18n";
import { pickPicture } from "../../collections/pickPicture";
import { GaButton } from "./Buttons";
import { inkFor } from "../../navigation/sceneLook";
import { ArrowLeft } from "lucide-react";
import { imageToDataUrl, resetSlantArt, restoreSlant, setSlantArt, setSlantBackground, snapshotSlant, useSlantArt, useSlantBackground, type SlantSnapshot } from "./slantArt";
import { useOpeningSettled } from "../../centralDialog/openingSettled";
import { loadSessionImage } from "../../sessionImages";
import { useDrawLines } from "../../motion/drawLines";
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
  /** La franja que conviene abrir primero: late suave. */
  beat?: boolean;
}

/**
 * Una portada de franjas diagonales (docs/GUI_DESIGN.md §4.59, referencia de Seba, 2026-11-30): la presentación en el
 * papel de arriba a la izquierda y, cruzándolo, una franja numerada por sección. Las fotos van en grises y la señalada
 * toma color. **Nada se abre encima:** la franja elegida se ensancha y muestra su contenido adentro, y las demás
 * quedan angostas a los lados para pasar de una a otra. Se vuelve a la portada con «Volver» (arriba del contenido), con Escape o eligiendo otra franja: no es un diálogo, así que no lleva cruz de cerrar.
 */
/** El recorrido de bienvenida pasa una sola vez por sesión. */
let waved = false;
/** Cuánto dura el barrido entero y cuánto se queda cada franja en el efecto, en segundos. */
const WAVE_TOTAL = 1.5, WAVE_HOLD = .5;
/** Espera desde que la aplicación abrió: lo que tardan en dibujarse el logo y las líneas (motion/drawLines.ts). */
const WAVE_AFTER = 2.8;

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
  // The part being edited: the cover itself (`root`, its background) or one of its strips, picked on screen or in the tree.
  const [picked, setPicked] = useState("root");
  const drag = useRef<{ key: string; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const target = useRef("");
  const editable = Boolean(artKey) && open === null;
  const editKey = (id: string) => `${artKey}:${id}`;
  const placed = (key: string) => edits[key] ?? items.find(item => editKey(item.id) === key)?.artPlace;
  const replace = (key: string, file: File | undefined) => {
    if (file?.type.startsWith("image/")) void imageToDataUrl(file).then(src => setSlantArt(key, { src, dx: 0, dy: 0, zoom: 1 })).catch(() => undefined);
  };
  const press = (event: PointerEvent<HTMLButtonElement>, key: string, part: string) => {
    if (!editing) return;
    setPicked(part);
    const edit = placed(key);
    drag.current = { key, x: event.clientX, y: event.clientY, dx: edit?.dx ?? 0, dy: edit?.dy ?? 0, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    // El reflejo de la superficie sigue al puntero (CSS lee --ga-glare-x / --ga-glare-y, como en las cartas de los juegos).
    const at = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--ga-glare-x", `${Math.round((event.clientX - at.left) / at.width * 100)}%`);
    event.currentTarget.style.setProperty("--ga-glare-y", `${Math.round((event.clientY - at.top) / at.height * 100)}%`);
    const now = drag.current, box = root.current;
    if (!now || !box || (event.clientX === now.x && event.clientY === now.y)) return;
    now.moved = true;
    setSlantArt(now.key, { dx: now.dx + (event.clientX - now.x) / box.clientWidth * 100, dy: now.dy + (event.clientY - now.y) / box.clientHeight * 100, zoom: placed(now.key)?.zoom ?? 1 }, false);
  };
  // A tap only selects the strip: saving then would replace the factory placing of its picture with a centred one.
  const release = () => { if (drag.current?.moved) setSlantArt(drag.current.key, {}); drag.current = null; };
  /** Where a strip's picture is: the three values travel together, so changing one keeps the factory placing of the others. */
  const place = (key: string, patch: { dx?: number; dy?: number; zoom?: number }) => setSlantArt(key, { dx: placed(key)?.dx ?? 0, dy: placed(key)?.dy ?? 0, zoom: placed(key)?.zoom ?? 1, ...patch });
  const zoomBy = (key: string, step: number) => place(key, { zoom: Math.min(4, Math.max(.3, (placed(key)?.zoom ?? 1) * step)) });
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
  const firstCustomArt = artKey && items.length > 1 ? edits[editKey(items[0].id)]?.src : undefined;
  const sharedArt = firstCustomArt && items.every(item => edits[editKey(item.id)]?.src === firstCustomArt) ? firstCustomArt : undefined;
  const sharedAspect = useSharedArtAspect(sharedArt);
  const pickedItem = items.find(item => item.id === picked);
  const pickedKey = pickedItem ? editKey(pickedItem.id) : "";
  const last = useRef<string | null>(null);
  // Editing: what is touched shows at once; «Guardar» keeps it, «Cancelar» (or leaving, or the pencil again) puts back what was there.
  const before = useRef<SlantSnapshot | null>(null);
  const startEdit = () => { before.current = snapshotSlant(); setPicked("root"); setEditing(true); };
  const saveEdit = () => { before.current = null; setEditing(false); };
  const cancelEdit = () => { if (before.current) restoreSlant(before.current); before.current = null; setEditing(false); };
  useEffect(() => { if (!editable && editing) cancelEdit(); }, [editable]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = useRef(onOpen); change.current = onOpen;

  // Al abrir, el foco pasa al contenido; al cerrar, vuelve a la franja de la que se vino.
  useEffect(() => {
    if (open) panel.current?.focus({ preventScroll: true });
    else if (last.current) {
      const node = root.current;
      node?.querySelector<HTMLElement>(`[data-section="${last.current}"] button.ga-slant-shape`)?.focus({ preventScroll: true });
      // Al volver, la portada queda como estaba antes de entrar: el foco devuelto y el puntero que quedó quieto sobre una franja
      // no la agrandan (data-quiet, que lee el sabor) hasta que la persona mueve el puntero o toca una tecla.
      if (node) {
        node.setAttribute("data-quiet", "");
        const wake = () => { node.removeAttribute("data-quiet"); off(); };
        let from: { x: number; y: number } | null = null;
        const move = (event: globalThis.PointerEvent) => { from ??= { x: event.clientX, y: event.clientY }; if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > 6) wake(); };
        const off = () => { window.removeEventListener("pointermove", move); window.removeEventListener("keydown", wake); window.removeEventListener("pointerdown", wake); };
        window.addEventListener("pointermove", move);
        window.addEventListener("keydown", wake);
        window.addEventListener("pointerdown", wake);
        last.current = open;
        return () => { off(); node.removeAttribute("data-quiet"); };
      }
    }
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
      const m = { start: px("var(--ga-slant-start)"), over: px("var(--ga-slant-over)"), gap: px("var(--ga-slant-gap)"), end: px("var(--ga-slant-end)"), lean: px("min(var(--ga-slant-rise), var(--ga-slant-run))"), top: px("var(--ga-slant-top)"), bottom: px("var(--ga-slant-bottom)"), d1: px("var(--ga-trim-gap-1)"), d2: px("var(--ga-trim-gap-2)"), pad: px("var(--ga-space-4)"), hatch: px("var(--ga-trim-hatch-h)"), hatchAt: px("38cqh"), room: px("var(--ga-space-3)"), least: px("var(--ga-slant-wrap-min)"), keep: px("calc(var(--ga-slant-wrap-keep) * 100px)") / 100 };
      probe.remove();
      // A paragraph of the introduction marked `data-slant-wrap` takes the shape of the free space beside the first strip: each
      // line reaches its diagonal, and the letter gets smaller (never under the minimum) until the text ends while the
      // lines are still wide, so it never turns into a long narrow column.
      el.querySelectorAll<HTMLElement>(".ga-slant-intro > [data-slant-wrap]").forEach(node => {
        // The size goes through `--ga-p-size`, the way content.css lets a paragraph differ from the rest (its own rule is `!important`).
        node.style.removeProperty("--ga-p-size");
        const holder = node.parentElement!;
        const style = getComputedStyle(node);
        const padTop = parseFloat(style.paddingTop);
        const x = holder.offsetLeft + node.offsetLeft;
        const y = holder.offsetTop + node.offsetTop + padTop;
        const height = Math.max(0, h - y - m.pad), run = m.bottom - m.top;
        const narrow = m.start + m.over + m.gap / 2 - m.room - x;
        const free = (at: number) => Math.max(0, narrow + m.lean * Math.min(1, Math.max(0, (m.bottom - y - at) / run)));
        const width = free(0);
        const turns = [0, m.top - y, m.bottom - y, height].filter(at => at >= 0 && at <= height).sort((a, b) => a - b);
        const points = [...turns.map(at => `${free(at)}px ${at}px`), `${width}px ${height}px`, `${width}px 0px`];
        node.style.width = `${width}px`;
        node.style.setProperty("--ga-slant-wrap-h", `${height}px`);
        node.style.setProperty("--ga-slant-wrap-shape", `polygon(${points.join(", ")})`);
        // The lowest the text may end: where a line still has this share of the width of the first one.
        const climb = m.lean ? (width * m.keep - narrow) / m.lean : 0;
        const limit = climb > 0 ? Math.min(height, m.bottom - y - climb * run) : height;
        const text = document.createRange();
        text.selectNodeContents(node);
        const ends = () => Math.max(0, ...[...text.getClientRects()].map(line => line.bottom)) - node.getBoundingClientRect().top - padTop;
        let size = parseFloat(style.fontSize);
        while (size > m.least && ends() > limit) {
          size = Math.max(m.least, size - 0.5);
          node.style.setProperty("--ga-p-size", `${size}px`);
        }
      });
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
    // The title above a wrapped paragraph decides at which height that paragraph starts.
    el.querySelectorAll(".ga-slant-intro > :not([data-slant-wrap])").forEach(node => observer.observe(node));
    // Another language or a late font changes how much room the wrapped text takes.
    const words = new MutationObserver(measure);
    el.querySelectorAll(".ga-slant-intro > [data-slant-wrap]").forEach(node => words.observe(node, { childList: true, characterData: true, subtree: true }));
    void document.fonts?.ready.then(() => { if (el.isConnected) measure(); });
    return () => { observer.disconnect(); words.disconnect(); };
  }, []);

  // The structure lines (mouldings, grilles, grid) draw themselves when the page is entered.
  useDrawLines(root, trim !== null);
  const opened = useOpeningSettled();

  // La primera vez que se abre la portada, un barrido de derecha a izquierda: cada franja toma su efecto de «señalada»
  // (el zoom y el resto) un instante, como si el puntero pasara por encima. Todo dura 1,5 s (Seba, 2026-12-17).
  useGSAP(() => {
    const el = root.current;
    if (!el || waved || !items.length || !opened) return;
    const shapes = [...el.querySelectorAll<HTMLElement>(".ga-slant-shape")].reverse();
    const step = shapes.length > 1 ? (WAVE_TOTAL - WAVE_HOLD) / (shapes.length - 1) : 0;
    const timeline = gsap.timeline({ delay: WAVE_AFTER });
    shapes.forEach((shape, index) => {
      timeline.call(() => shape.setAttribute("data-wave", ""), undefined, index * step);
      timeline.call(() => shape.removeAttribute("data-wave"), undefined, index * step + WAVE_HOLD);
    });
    timeline.call(() => { waved = true; }, undefined, WAVE_TOTAL);
    return () => shapes.forEach(shape => shape.removeAttribute("data-wave"));
  }, { scope: root, dependencies: [items.length > 0, opened] });


  return <div ref={root} className="ga-slant" data-open={shown >= 0 || undefined} data-editing={editing || undefined} data-shared-art={Boolean(sharedArt) || undefined} data-ink={paper ? inkFor(paper) : undefined} style={{ "--ga-slant-count": items.length, "--ga-slant-bg-from": paper?.from, "--ga-slant-bg-to": paper?.to, "--ga-slant-shared-src": sharedAspect && sharedArt ? `url(${JSON.stringify(sharedArt)})` : undefined } as CSSProperties}>
    {/* Las molduras: líneas finas que acompañan el contorno de las franjas (las de la punta de cada lado) y un rayado, como los paneles de un equipo. */}
    {trim ? <svg className="ga-slant-trim" viewBox={`0 0 ${trim.w} ${trim.h}`} aria-hidden="true">
      {trim.paths.map((d, n) => <path key={n} d={d} pathLength={1} data-draw="1" data-soft={n % 2 ? "" : undefined} />)}
      {trim.hatch.map(([x1, y1, x2, y2], n) => <line key={n} x1={x1} y1={y1} x2={x2} y2={y2} pathLength={1} data-draw="2" />)}
    </svg> : null}
    <header className="ga-slant-intro">{intro}</header>
    {badge ? <svg className="ga-slant-grid" viewBox="0 0 300 500" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 4 }, (_, n) => <line key={`v${n}`} x1={n * 100} y1="0" x2={n * 100} y2="500" pathLength={1} data-draw="2" />)}
      {Array.from({ length: 6 }, (_, n) => <line key={`h${n}`} x1="0" y1={n * 100} x2="300" y2={n * 100} pathLength={1} data-draw="2" />)}
    </svg> : null}
    {badge ? <div className="ga-slant-badge" aria-hidden="true">{badge}</div> : null}
    {editable ? <div className="ga-slant-editbar">
      <GaEditToggle editing={editing} hint={t(editing ? "slantEditHint" : "slantEdit")} onToggle={() => (editing ? cancelEdit() : startEdit())} />
      {editing ? <GaInspector id="slant-edit" noClose selected={picked} onSelect={setPicked} onClose={cancelEdit}
        nodes={[{ id: "root", label: t("slantCover"), icon: <PanelsTopLeft size={14} aria-hidden="true" />, children: items.map(item => ({ id: item.id, label: item.title, icon: <ImageIcon size={14} aria-hidden="true" /> })) }]}
        foot={<>
          <GaButton onClick={cancelEdit}>{t("editCancel")}</GaButton>
          <GaButton variant="primary" icon={<Check size={16} aria-hidden="true" />} onClick={saveEdit}>{t("editSave")}</GaButton>
        </>}>
        {pickedItem ? <GaPropGroup key={pickedItem.id} title={t("slantImage")}>
          <GaPropSlider label={t("slantZoom")} min={30} max={400} step={5} value={Math.round((placed(pickedKey)?.zoom ?? 1) * 100)} onChange={zoom => place(pickedKey, { zoom: zoom / 100 })} />
          <GaPropSlider label={t("slantMoveX")} min={-100} max={100} step={1} value={Math.round(placed(pickedKey)?.dx ?? 0)} onChange={dx => place(pickedKey, { dx })} />
          <GaPropSlider label={t("slantMoveY")} min={-100} max={100} step={1} value={Math.round(placed(pickedKey)?.dy ?? 0)} onChange={dy => place(pickedKey, { dy })} />
          <GaButton icon={<ImagePlus size={16} aria-hidden="true" />} onClick={() => { target.current = pickedKey; void pickPicture(picker.current, t("artImagesFilter"), file => replace(target.current, file)); }}>{t("slantChangeImage")}</GaButton>
          {edits[pickedKey] ? <GaButton icon={<RotateCcw size={16} aria-hidden="true" />} onClick={() => resetSlantArt(pickedKey)}>{t("slantResetImage")}</GaButton> : null}
          <p className="ga-hint">{t("slantEditHint")}</p>
        </GaPropGroup> : <GaPropGroup key="root" title={t("slantBackground")}>
          {(["from", "to"] as const).map(side => <GaPropColor key={side} label={t(side === "from" ? "slantColorTop" : "slantColorBottom")}
            value={paper?.[side] ?? cssColor(root.current, side === "from" ? "--ga-slant-paper" : "--ga-slant-paper-deep")}
            onChange={value => setSlantBackground(artKey!, { from: paper?.from ?? cssColor(root.current, "--ga-slant-paper"), to: paper?.to ?? cssColor(root.current, "--ga-slant-paper-deep"), [side]: value })} />)}
          {paper ? <GaButton icon={<RotateCcw size={16} aria-hidden="true" />} onClick={() => setSlantBackground(artKey!, null)}>{t("slantBackgroundReset")}</GaButton> : null}
          <p className="ga-hint">{t("slantPickHint")}</p>
        </GaPropGroup>}
      </GaInspector> : null}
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
        return <li key={item.id} className="ga-slant-item" data-section={item.id} data-picked={(editing && picked === item.id) || undefined} data-open={on || undefined} data-beat={item.beat ? true : undefined}
          style={{ "--ga-slant-i": index, "--ga-slant-art-x": item.artFocus ?? "50% 50%", "--ga-slant-art-dx": `${edit?.dx ?? 0}cqw`, "--ga-slant-art-dy": `${edit?.dy ?? 0}cqh`, "--ga-slant-art-zoom": edit?.zoom ?? 1, "--ga-slant-after": shown >= 0 && index > shown ? 1 : 0, "--ga-slant-tint": item.tint } as CSSProperties}>
          {/* La sombra va en la capa: puesta en el botón, su propio recorte se la comería. */}
          <span className="ga-slant-layer">
            <button type="button" className="ga-slant-shape" data-art={art ? true : undefined} aria-expanded={on} tabIndex={on ? -1 : undefined}
              aria-label={item.title} aria-describedby={`${id}-${item.id}`} onClick={() => { if (editing) setPicked(item.id); else onOpen(item.id); }}
              onPointerDown={event => press(event, key, item.id)} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
              onWheel={event => wheel(event, key)} onDragOver={event => { if (editing) event.preventDefault(); }} onDrop={event => drop(event, key)}>
              {art ? <span className="ga-slant-art">{sharedArt ? <SharedSlantPic aspect={sharedAspect} /> : <SlantPic src={art} own={Boolean(edit?.src)} />}</span> : null}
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

/** One decoder and one image URL on the parent; each strip is only a view onto that resource. */
function useSharedArtAspect(src: string | undefined): number | undefined {
  const [ready, setReady] = useState<{ src: string; aspect: number }>();
  useEffect(() => {
    if (!src) return;
    let active = true;
    void loadSessionImage(src).then(image => {
      if (active && image?.naturalHeight) setReady({ src, aspect: image.naturalWidth / image.naturalHeight });
    });
    return () => { active = false; };
  }, [src]);
  return ready?.src === src ? ready?.aspect : undefined;
}

function SharedSlantPic({ aspect }: { aspect?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const tile = ref.current;
    if (!tile || !aspect) return;
    const fit = () => {
      if (!tile.clientWidth || !tile.clientHeight) return;
      const box = tile.clientWidth / tile.clientHeight;
      tile.style.setProperty("--ga-slant-own-fit", String(Math.max(box / aspect, aspect / box)));
      tile.dataset.fitted = "";
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(tile);
    return () => {
      observer.disconnect();
      delete tile.dataset.fitted;
      tile.style.removeProperty("--ga-slant-own-fit");
    };
  }, [aspect]);
  return <span ref={ref} className="ga-slant-pic ga-slant-pic-shared" data-own="" aria-hidden="true" />;
}

/**
 * La foto de una franja. La que trae la aplicación llena la franja (`cover`). La que puso la persona se muestra **entera**
 * y arranca con el mismo tamaño que tendría llenando la franja: así nada queda recortado de antemano y, al achicarla o
 * moverla, aparece lo que había quedado afuera (Seba, 2026-12-17).
 */
function SlantPic({ src, own }: { src: string; own: boolean }) {
  const ref = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const image = ref.current;
    if (!image || !own) return;
    const fit = () => {
      const { naturalWidth, naturalHeight, clientWidth, clientHeight } = image;
      if (!image.complete || !naturalWidth || !naturalHeight || !clientWidth || !clientHeight) return;
      const box = clientWidth / clientHeight, pic = naturalWidth / naturalHeight;
      image.style.setProperty("--ga-slant-own-fit", String(Math.max(box / pic, pic / box)));
      image.dataset.fitted = "";
    };
    delete image.dataset.fitted;
    image.addEventListener("load", fit);
    fit();
    // The first layout can be zero-height while the opening screen is still covering this page.
    const observer = new ResizeObserver(fit);
    observer.observe(image);
    return () => {
      observer.disconnect();
      image.removeEventListener("load", fit);
      delete image.dataset.fitted;
      image.style.removeProperty("--ga-slant-own-fit");
    };
  }, [own, src]);
  return <img ref={ref} className="ga-slant-pic" data-own={own || undefined} src={src} alt="" draggable={false} />;
}
