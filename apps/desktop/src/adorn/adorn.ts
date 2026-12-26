/**
 * Un **adorno animado**: elementos del jugador (imágenes, texto, humo) puestos a distintas profundidades dentro de una
 * caja, horizontal o vertical. El diseño aprobado está en vault/Adornos animados.md; el modelo de planos sale de su
 * editor «Depth Studio». Es solo datos: lo dibuja AdornStage.tsx y lo edita AdornEditor.tsx.
 */
import { useSyncExternalStore } from "react";
import { ADORN_ICON_NAMES } from "./icons";

export const ADORN_KINDS = ["image", "text", "smoke", "icon"] as const;
export type AdornKind = (typeof ADORN_KINDS)[number];
export const ADORN_BLENDS = ["normal", "screen", "multiply", "overlay", "soft-light", "lighten", "color-dodge", "darken", "color-burn", "hard-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"] as const;
export type AdornBlend = (typeof ADORN_BLENDS)[number];
export const ADORN_MOTIONS = ["none", "float", "sway", "spin", "spin-back"] as const;
export type AdornMotion = (typeof ADORN_MOTIONS)[number];
export const ADORN_FONTS = ["display", "text", "mono", "scene", "round", "tech", "condensed", "narrow", "slab", "sport", "retro", "ui", "serif", "script"] as const;
export type AdornFont = (typeof ADORN_FONTS)[number];

export const ADORN_ALIGNS = ["start", "center", "end"] as const;
export type AdornAlign = (typeof ADORN_ALIGNS)[number];

export interface AdornLayer {
  id: string;
  kind: AdornKind;
  src?: string;
  text?: string;
  /** El nombre del icono, de la lista de icons.ts. */
  icon?: string;
  /** El centro, en porcentajes de la caja. */
  x: number;
  y: number;
  /** El ancho en porcentaje del ancho de la caja (en el texto, el alto de la letra en porcentaje del alto). */
  size: number;
  /** 0 es el fondo y 100 lo más cercano: ordena los planos y decide cuánto se mueve cada uno con el puntero. */
  depth: number;
  opacity: number;
  blur: number;
  blend: AdornBlend;
  /** El color del texto y del humo, y con el que se tiñe una imagen. */
  color: string;
  /** Cuánto se tiñe una imagen, de 0 a 1. */
  tint: number;
  motion: AdornMotion;
  /** Cuántos segundos tarda una vuelta o un vaivén. */
  time: number;
  flip: boolean;
  /** La letra de un texto: una de las del sabor (sin dato, la de los títulos). */
  font: AdornFont;
  /** Un elemento oculto se conserva pero no se dibuja. */
  hidden: boolean;

  // --- Transformar (todos los elementos) ---
  /** Giro en grados, alrededor del centro. */
  rotate: number;
  /** Alto sobre ancho en porcentaje del normal: 100 no deforma. */
  stretch: number;
  /** Inclinación en grados, horizontal y vertical. */
  skewX: number;
  skewY: number;
  /** Espejo vertical (el horizontal es `flip`). */
  flipY: boolean;

  // --- Aspecto: ajustes de color, en porcentaje (100 = como está) ---
  brightness: number;
  contrast: number;
  saturate: number;
  /** Cambio de tono en grados. */
  hue: number;
  /** Escala de grises, sepia e inversión, de 0 a 1. */
  gray: number;
  sepia: number;
  invert: number;

  // --- Sombra o resplandor (sigue la forma del dibujo, también la del texto) ---
  shadowAlpha: number;
  shadowColor: string;
  shadowBlur: number;
  shadowX: number;
  shadowY: number;

  /** Cuánto se mueve este elemento con el puntero, a lo ancho y a lo alto: 0 lo deja quieto, 1 es lo que le toca por su profundidad. */
  parallaxX: number;
  parallaxY: number;

  // --- Contorno: el borde de un texto (trazo), de una imagen o de un icono ---
  strokeWidth: number;
  strokeColor: string;

  // --- Imagen ---
  /** Esquinas redondeadas, en porcentaje (50 es un círculo). */
  radius: number;
  /** Cuánto se desvanecen los bordes de la imagen, en porcentaje. */
  fade: number;

  // --- Texto ---
  weight: number;
  italic: boolean;
  underline: boolean;
  upper: boolean;
  align: AdornAlign;
  /** Espacio entre letras en centésimas de em, e interlineado. */
  spacing: number;
  leading: number;
  /** Degradé del color del texto: el segundo color y el ángulo (con opacidad 0, sin degradé). */
  color2: string;
  gradient: number;
  angle: number;
  /** El recuadro de atrás del texto: color, opacidad, relleno y esquinas. */
  boxColor: string;
  boxAlpha: number;
  boxPad: number;
  boxRadius: number;

  // --- Icono ---
  /** Grosor de la línea del icono y si va relleno. */
  line: number;
  fill: boolean;
}

export interface Adorn {
  layers: readonly AdornLayer[];
  /** Cuánto se desenfoca lo que está lejos del plano enfocado (0: sin autofoco). */
  focus: number;
  /** El plano que está nítido cuando el puntero no señala ninguno. */
  focusDepth: number;
  /** Cuánto humo: 0 lo apaga y 1 es como está armado (sin dato, 1). */
  smoke?: number;
  /** Cuánto se mueven los planos con el puntero: 0 quietos, 1 lo normal (sin dato, 1). */
  parallax?: number;
}

/** La proporción de cada lugar: el banner es ancho y bajo; el panel del costado, alto y angosto. */
export const ADORN_RATIO = { banner: 6, side: .36 } as const;

export const EMPTY_ADORN: Adorn = { layers: [], focus: 0, focusDepth: 50 };

const number = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const hex = (value: unknown, fallback: string) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
const oneOf = <T,>(list: readonly T[], value: unknown, fallback: T): T =>
  (list as readonly unknown[]).includes(value) ? value as T : fallback;

export function newLayer(kind: AdornKind, extra: Partial<AdornLayer> = {}): AdornLayer {
  return {
    id: Math.random().toString(36).slice(2, 9), kind, x: 50, y: 50, size: kind === "text" ? 18 : kind === "smoke" ? 50 : kind === "icon" ? 5 : 40,
    depth: 50, opacity: kind === "smoke" ? .7 : 1, blur: 0, blend: kind === "smoke" ? "screen" : "normal",
    color: "#ffffff", tint: 0, motion: kind === "text" ? "none" : "float", time: 6, flip: false, font: "display", hidden: false,
    rotate: 0, stretch: 100, skewX: 0, skewY: 0, flipY: false, brightness: 100, contrast: 100, saturate: 100, hue: 0, gray: 0, sepia: 0, invert: 0,
    shadowAlpha: 0, shadowColor: "#000000", shadowBlur: 8, shadowX: 0, shadowY: 4, strokeWidth: 0, strokeColor: "#000000", radius: 0, fade: 0,
    parallaxX: 1, parallaxY: 1, weight: 400, italic: false, underline: false, upper: false, align: "center", spacing: 0, leading: 1, color2: "#ff6a00", gradient: 0, angle: 90,
    boxColor: "#000000", boxAlpha: 0, boxPad: 1, boxRadius: 0, line: 1.75, fill: false, ...(kind === "icon" ? { icon: "star" } : {}), ...extra,
  };
}

/** Lo guardado, leído con desconfianza: cada valor fuera de rango o desconocido vuelve a lo de fábrica. */
export function readAdorn(raw: unknown): Adorn | undefined {
  const from = raw as Partial<Adorn> | null | undefined;
  if (!from || !Array.isArray(from.layers)) return undefined;
  const layers = (from.layers as Array<Partial<AdornLayer>>).filter(item => item && ADORN_KINDS.includes(item.kind as AdornKind)).map(item => {
    const base = newLayer(item.kind as AdornKind);
    return {
      id: typeof item.id === "string" && item.id ? item.id : base.id, kind: base.kind,
      src: typeof item.src === "string" ? item.src : undefined, text: typeof item.text === "string" ? item.text : undefined,
      icon: item.kind === "icon" ? (ADORN_ICON_NAMES.includes(item.icon ?? "") ? item.icon : "star") : undefined,
      x: number(item.x, base.x, -50, 150), y: number(item.y, base.y, -50, 150), size: number(item.size, base.size, 1, 300),
      depth: number(item.depth, base.depth, 0, 100), opacity: number(item.opacity, base.opacity, 0, 1), blur: number(item.blur, 0, 0, 40),
      blend: oneOf(ADORN_BLENDS, item.blend, base.blend), color: /^#[0-9a-f]{6}$/i.test(item.color ?? "") ? item.color! : base.color,
      tint: number(item.tint, 0, 0, 1), motion: oneOf(ADORN_MOTIONS, item.motion, base.motion), time: number(item.time, base.time, .2, 60),
      flip: item.flip === true, font: oneOf(ADORN_FONTS, item.font, base.font), hidden: item.hidden === true,
      rotate: number(item.rotate, 0, -360, 360), stretch: number(item.stretch, 100, 10, 400), skewX: number(item.skewX, 0, -80, 80), skewY: number(item.skewY, 0, -80, 80), flipY: item.flipY === true,
      brightness: number(item.brightness, 100, 0, 300), contrast: number(item.contrast, 100, 0, 300), saturate: number(item.saturate, 100, 0, 300), hue: number(item.hue, 0, -180, 180),
      gray: number(item.gray, 0, 0, 1), sepia: number(item.sepia, 0, 0, 1), invert: number(item.invert, 0, 0, 1),
      shadowAlpha: number(item.shadowAlpha, 0, 0, 1), shadowColor: hex(item.shadowColor, base.shadowColor), shadowBlur: number(item.shadowBlur, base.shadowBlur, 0, 100),
      shadowX: number(item.shadowX, 0, -100, 100), shadowY: number(item.shadowY, base.shadowY, -100, 100),
      strokeWidth: number(item.strokeWidth, 0, 0, 40), strokeColor: hex(item.strokeColor, base.strokeColor), radius: number(item.radius, 0, 0, 50), fade: number(item.fade, 0, 0, 50),
      parallaxX: number(item.parallaxX, 1, 0, 3), parallaxY: number(item.parallaxY, 1, 0, 3),
      weight: number(item.weight, 400, 100, 900), italic: item.italic === true, underline: item.underline === true, upper: item.upper === true, align: oneOf(ADORN_ALIGNS, item.align, "center"),
      spacing: number(item.spacing, 0, -20, 100), leading: number(item.leading, 1, .5, 3), color2: hex(item.color2, base.color2), gradient: number(item.gradient, 0, 0, 1), angle: number(item.angle, 90, 0, 360),
      boxColor: hex(item.boxColor, base.boxColor), boxAlpha: number(item.boxAlpha, 0, 0, 1), boxPad: number(item.boxPad, 1, 0, 20), boxRadius: number(item.boxRadius, 0, 0, 50),
      line: number(item.line, 1.75, .25, 4), fill: item.fill === true,
    };
  });
  return {
    layers, focus: number(from.focus, 0, 0, 20), focusDepth: number(from.focusDepth, 50, 0, 100),
    smoke: number(from.smoke, 1, 0, 1.5), parallax: number(from.parallax, 1, 0, 2),
  };
}

/** Qué adorno se está editando y qué elemento está elegido. Lo comparten el escenario y su panel. */
export interface AdornEditing { key: string; layer: string | null }
let editing: AdornEditing | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const read = () => editing;
export const useAdornEditing = () => useSyncExternalStore(subscribe, read, read);
export function editAdorn(next: AdornEditing | null): void {
  editing = next;
  listeners.forEach(listener => listener());
}
