/**
 * Un **adorno animado**: elementos del jugador (imágenes, texto, humo) puestos a distintas profundidades dentro de una
 * caja, horizontal o vertical. El diseño aprobado está en vault/Adornos animados.md; el modelo de planos sale de su
 * editor «Depth Studio». Es solo datos: lo dibuja AdornStage.tsx y lo edita AdornEditor.tsx.
 */
import { useSyncExternalStore } from "react";

export const ADORN_KINDS = ["image", "text", "smoke"] as const;
export type AdornKind = (typeof ADORN_KINDS)[number];
export const ADORN_BLENDS = ["normal", "screen", "multiply", "overlay", "soft-light", "lighten", "color-dodge"] as const;
export type AdornBlend = (typeof ADORN_BLENDS)[number];
export const ADORN_MOTIONS = ["none", "float", "sway", "spin", "spin-back"] as const;
export type AdornMotion = (typeof ADORN_MOTIONS)[number];

export interface AdornLayer {
  id: string;
  kind: AdornKind;
  src?: string;
  text?: string;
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
const oneOf = <T,>(list: readonly T[], value: unknown, fallback: T): T =>
  (list as readonly unknown[]).includes(value) ? value as T : fallback;

export function newLayer(kind: AdornKind, extra: Partial<AdornLayer> = {}): AdornLayer {
  return {
    id: Math.random().toString(36).slice(2, 9), kind, x: 50, y: 50, size: kind === "text" ? 18 : kind === "smoke" ? 50 : 40,
    depth: 50, opacity: kind === "smoke" ? .7 : 1, blur: 0, blend: kind === "smoke" ? "screen" : "normal",
    color: "#ffffff", tint: 0, motion: kind === "text" ? "none" : "float", time: 6, flip: false, ...extra,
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
      x: number(item.x, base.x, -50, 150), y: number(item.y, base.y, -50, 150), size: number(item.size, base.size, 1, 300),
      depth: number(item.depth, base.depth, 0, 100), opacity: number(item.opacity, base.opacity, 0, 1), blur: number(item.blur, 0, 0, 40),
      blend: oneOf(ADORN_BLENDS, item.blend, base.blend), color: /^#[0-9a-f]{6}$/i.test(item.color ?? "") ? item.color! : base.color,
      tint: number(item.tint, 0, 0, 1), motion: oneOf(ADORN_MOTIONS, item.motion, base.motion), time: number(item.time, base.time, .2, 60),
      flip: item.flip === true,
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
