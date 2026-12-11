import { useEffect, useMemo, useState, type CSSProperties } from "react";
import CircularScrollbar from "../../CircularScrollbar";
import { useI18n } from "../../i18n";

/**
 * **Una sola barra de desplazamiento en toda la aplicación** (Seba, 2026-11-28): la línea fina con la perilla
 * redonda. Se monta una vez (main.tsx) y le pone la perilla a todo lo que se desplaza hacia abajo, sin que cada
 * pantalla tenga que acordarse. Donde ya hay una `CircularScrollbar` puesta a mano, no agrega otra.
 *
 * La perilla se dibuja por encima de la página, sobre el borde derecho de su zona, para no meter nada adentro de
 * lo que dibuja cada vista. Mientras está, la barra nativa de esa zona se oculta (`data-ga-knob`).
 */
type Area = { element: HTMLElement; top: number; left: number; height: number };

const MIN_HEIGHT = 80;
let serial = 0;

function scrollAreas(): Area[] {
  const manual = new Set(Array.from(document.querySelectorAll(".ga-circle-scrollbar"))
    .filter(bar => !bar.closest(".ga-auto-scroll")).map(bar => bar.getAttribute("aria-controls")));
  const areas: Area[] = [];
  for (const element of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
    // El alto primero, que es barato; el estilo solo se pregunta a lo que de verdad desborda.
    if (element.clientHeight < MIN_HEIGHT || element.scrollHeight <= element.clientHeight + 1) continue;
    if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) continue;
    // La ventana de propiedades usa la barra del sistema (inspector.css).
    if (element.closest(".ga-inspector, .ga-insp-menu")) continue;
    if (element.id && manual.has(element.id)) continue;
    const overflow = getComputedStyle(element).overflowY;
    if (overflow !== "auto" && overflow !== "scroll") continue;
    const box = element.getBoundingClientRect();
    if (!box.width || box.bottom <= 0 || box.top >= window.innerHeight) continue;
    // Solo si la zona se ve: ni tapada por un diálogo, ni escondida, ni fuera de la ventana.
    const x = Math.min(window.innerWidth - 1, Math.max(0, box.right - 6));
    const y = Math.min(window.innerHeight - 1, Math.max(0, box.top + box.height / 2));
    const hit = document.elementsFromPoint?.(x, y).find(node => !node.closest(".ga-auto-scroll"));
    if (!hit || !element.contains(hit)) continue;
    if (!element.id) element.id = `ga-scroll-${++serial}`;
    areas.push({ element, top: Math.round(box.top), left: Math.round(box.right), height: Math.round(box.height) });
  }
  return areas;
}

const same = (a: Area[], b: Area[]) => a.length === b.length && a.every((area, index) =>
  area.element === b[index].element && area.top === b[index].top && area.left === b[index].left && area.height === b[index].height);

function Knob({ area, label }: { area: Area; label: string }) {
  const target = useMemo(() => ({ current: area.element as HTMLDivElement }), [area.element]);
  useEffect(() => {
    area.element.setAttribute("data-ga-knob", "");
    return () => area.element.removeAttribute("data-ga-knob");
  }, [area.element]);
  return <div className="ga-auto-scroll" style={{ "--ga-auto-x": `${area.left}px`, "--ga-auto-y": `${area.top}px`, "--ga-auto-h": `${area.height}px` } as CSSProperties}>
    <CircularScrollbar targetRef={target} label={label} />
  </div>;
}

export default function AutoScrollbars() {
  const { t } = useI18n();
  const [areas, setAreas] = useState<Area[]>([]);
  useEffect(() => {
    let timer = 0;
    const scan = () => { timer = 0; const next = scrollAreas(); setAreas(current => same(current, next) ? current : next); };
    const schedule = () => { if (!timer) timer = window.setTimeout(scan, 200); };
    // Las propias perillas no cuentan como cambio de la página, o se buscaría sin parar.
    const mutation = new MutationObserver(records => {
      if (records.some(record => !(record.target instanceof Element && record.target.closest(".ga-auto-scroll")))) schedule();
    });
    mutation.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("transitionend", schedule, true);
    document.addEventListener("animationend", schedule, true);
    // Lo que se mueve sin avisar (animaciones por código, imágenes que llegan) se alcanza en la vuelta siguiente.
    const slow = window.setInterval(schedule, 1000);
    schedule();
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(slow);
      mutation.disconnect();
      window.removeEventListener("resize", schedule);
      document.removeEventListener("transitionend", schedule, true);
      document.removeEventListener("animationend", schedule, true);
    };
  }, []);
  return <>{areas.map(area => <Knob key={area.element.id} area={area} label={t("scrollAreaLabel")} />)}</>;
}
