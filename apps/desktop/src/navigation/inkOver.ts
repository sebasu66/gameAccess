/**
 * La tinta del texto suelto sobre el fondo de la pantalla en que se está (Seba, 2026-12-02): blanca o negra según qué fondo
 * tiene debajo, decidida **de nuevo cada vez que cambia el diseño o el color de fondo**, y solo para esa pantalla (los
 * diseños son por página). Mira qué se ve realmente detrás del elemento —un color, o las dos puntas de un degradé— y se lo
 * pasa a `inkFor` (sceneLook.ts), la misma regla que ya usan los modos, así que toda la aplicación decide igual.
 */
import { useEffect, useState, type RefObject } from "react";
import { inkFor } from "./sceneLook";

/** Cualquier color de CSS (oklch, color(), nombre…) llevado a `#rrggbb` con un canvas, o null si no es un color. */
let probe: CanvasRenderingContext2D | null | undefined;
function toHex(color: string): string | null {
  if (probe === undefined) probe = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!probe) return null;
  probe.fillStyle = "#010203";
  probe.fillStyle = color;
  const value = probe.fillStyle;
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  const rgb = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value);
  return rgb ? `#${[rgb[1], rgb[2], rgb[3]].map(part => Number(part).toString(16).padStart(2, "0")).join("")}` : null;
}

const COLOR = /(rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|color\([^)]*\)|hsla?\([^)]*\)|lab\([^)]*\)|lch\([^)]*\)|#[0-9a-f]{3,8}\b)/gi;
/** Las puntas del fondo de un elemento: un color liso, o el primero y el último de su degradé; null si no pinta nada. */
function paint(element: Element): { from: string; to: string } | null {
  const style = getComputedStyle(element);
  const stops = (style.backgroundImage.match(COLOR) ?? []).map(toHex).filter((hex): hex is string => Boolean(hex));
  if (stops.length) return { from: stops[0], to: stops[stops.length - 1] };
  const solid = style.backgroundColor;
  const alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(solid)?.[1];
  if (solid === "transparent" || (alpha !== undefined && Number(alpha) < .5)) return null;
  const hex = toHex(solid);
  return hex ? { from: hex, to: hex } : null;
}

/** La tinta que se lee sobre lo que hay detrás del elemento: `"light"` es texto blanco, `"dark"` texto negro. */
export function inkOverElement(element: HTMLElement): "light" | "dark" {
  const box = element.getBoundingClientRect();
  const stack = document.elementsFromPoint(box.left + Math.min(box.width, 40) / 2, box.top + box.height / 2);
  for (const behind of stack) {
    if (behind === element || element.contains(behind) || behind.contains(element) && behind === document.documentElement) continue;
    const colours = paint(behind);
    if (colours) return inkFor(colours) === "dark" ? "dark" : "light";
  }
  return "light";
}

/**
 * La tinta que le toca al elemento, vuelta a calcular cuando cambia lo que tiene detrás: el diseño (atributos de la
 * página y de la pantalla), el tamaño, o `watch` (la pantalla en que se está). Se junta lo que cambia en una sola cuenta.
 */
export function useInkOver(ref: RefObject<HTMLElement>, watch: unknown): "light" | "dark" {
  const [ink, setInk] = useState<"light" | "dark">("light");
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let timer = 0;
    const update = () => { window.clearTimeout(timer); timer = window.setTimeout(() => setInk(inkOverElement(element)), 120); };
    const watched = [document.documentElement, ...document.querySelectorAll<HTMLElement>(".ga-slant, .ga-home-screen")];
    const mutations = new MutationObserver(update);
    watched.forEach(node => mutations.observe(node, { attributes: true, attributeFilter: ["style", "class", "data-ink", "data-ga-nav-mode"] }));
    const resize = new ResizeObserver(update);
    resize.observe(document.documentElement);
    update();
    // La pantalla puede tardar en armarse (fotos, animaciones de entrada): se mira otra vez cuando asienta.
    const settle = window.setTimeout(update, 900);
    return () => { window.clearTimeout(timer); window.clearTimeout(settle); mutations.disconnect(); resize.disconnect(); };
  }, [ref, watch]);
  return ink;
}
