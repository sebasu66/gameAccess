/**
 * Un **marco** (Seba, 2026-12-05): la moldura con lugar y forma —el banner de arriba, una columna del costado—. Lleva un
 * fondo y, encima, elementos (texto, imagen, humo) cada uno con sus propiedades y su profundidad. Es la pieza que
 * cualquier layout reusa; el lugar donde va lo decide el layout.
 */
import { EMPTY_ADORN, newLayer, readAdorn, type Adorn } from "../../adorn/adorn";
import { NO_BACKGROUND, backgroundPictures, readBackground, type PartBackground } from "./background";

export interface FrameBorder { show: boolean; color: string; width: number }
/**
 * `size` es cuánto ocupa: el alto del banner en % del alto de la pantalla, o el ancho de una columna en % del ancho.
 * El banner va anclado arriba, detrás de la miga de pan, y las columnas a sus costados.
 */
export interface Frame {
  on: boolean; size: number; border: FrameBorder; bg: PartBackground; adorn: Adorn;
  /** The elements may go past the frame's box (a character reaching into the grid); the background stays inside. */
  bleed?: boolean;
  /** Feathers the inner edge of the background (the one that meets the grid), in % of the frame, 0 = a hard edge. */
  fade?: number;
  /** Which edge the feathering is applied to; by default the inner one (the right of the left column, the left of the right one, the bottom of the banner). */
  fadeEdge?: FadeEdge;
}
export const FADE_EDGES = ["top", "bottom", "left", "right"] as const;
export type FadeEdge = (typeof FADE_EDGES)[number];
export const FRAME_SIZE = { banner: { min: 8, max: 60, fallback: 22 }, side: { min: 6, max: 40, fallback: 15 } } as const;

export const NO_BORDER: FrameBorder = { show: false, color: "#ffffff", width: 1 };
export const newFrame = (on: boolean, size: number = FRAME_SIZE.side.fallback): Frame => ({ on, size, border: NO_BORDER, bg: NO_BACKGROUND, adorn: EMPTY_ADORN });

/** Lo guardado; lo de antes de los marcos (un título y una imagen sueltos) pasa a ser un texto y un fondo de imagen. */
export function readFrame(raw: unknown, on: boolean, kind: "banner" | "side" = "side"): Frame {
  const from = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const adorn = readAdorn(from.adorn) ?? EMPTY_ADORN;
  const legacyTitle = typeof from.title === "string" && from.title && !from.adorn ? [newLayer("text", { text: from.title, x: 50, y: 20, depth: 70 })] : [];
  const bg = from.bg ? readBackground(from.bg) : typeof from.art === "string" ? { ...NO_BACKGROUND, kind: "image" as const, art: from.art } : NO_BACKGROUND;
  const range = FRAME_SIZE[kind];
  const size = typeof from.size === "number" && Number.isFinite(from.size) ? Math.min(range.max, Math.max(range.min, from.size)) : range.fallback;
  const border = (from.border && typeof from.border === "object" ? from.border : {}) as Record<string, unknown>;
  const width = typeof border.width === "number" && Number.isFinite(border.width) ? Math.min(12, Math.max(1, border.width)) : NO_BORDER.width;
  return { on: typeof from.on === "boolean" ? from.on : on, size, border: { show: border.show === true, color: typeof border.color === "string" && /^#[0-9a-f]{6}$/i.test(border.color) ? border.color : NO_BORDER.color, width }, bg, adorn: legacyTitle.length ? { ...adorn, layers: [...adorn.layers, ...legacyTitle] } : adorn, bleed: from.bleed === true, fade: typeof from.fade === "number" && Number.isFinite(from.fade) ? Math.min(100, Math.max(0, from.fade)) : 0, ...(FADE_EDGES.includes(from.fadeEdge as FadeEdge) ? { fadeEdge: from.fadeEdge as FadeEdge } : {}) };
}

/** Todo lo que pesa guardado: la imagen del fondo y las de los elementos. */
export const framePictures = (frame: Frame): Array<string | undefined> => [...backgroundPictures(frame.bg), ...frame.adorn.layers.map(layer => layer.src)];

/** La proporción de la composición de cada lugar. */
export const FRAME_RATIO = { banner: 6, side: .36 } as const;
