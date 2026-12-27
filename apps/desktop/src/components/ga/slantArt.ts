/**
 * Las fotos de las franjas que la persona cambió y acomodó con el lápiz de la portada (SlantIndex.tsx): la imagen
 * propia (reducida, en un data URL) y cuánto se corrió (`dx`, `dy`, en % del ancho y del alto de la portada) y se
 * agrandó (`zoom`). Se guardan en este equipo; sin cambios, la franja usa la foto que trae la aplicación.
 */
import { useSyncExternalStore } from "react";

export interface SlantArtEdit {
  src?: string; dx: number; dy: number; zoom: number;
  /** Grados, saturación en % (100 es la original) y modo de mezcla; sin dato, la imagen queda como estaba. */
  rotate?: number; saturate?: number; blend?: string;
}

/** Lo que se ve de los ajustes de aspecto de una imagen: giro, saturación y mezcla. */
export function artLook(edit: SlantArtEdit | undefined): { rotate?: string; filter?: string; mixBlendMode?: "normal" } {
  if (!edit) return {};
  return {
    ...(edit.rotate ? { rotate: `${edit.rotate}deg` } : {}),
    ...(edit.saturate !== undefined && edit.saturate !== 100 ? { filter: `saturate(${edit.saturate}%)` } : {}),
    ...(edit.blend && edit.blend !== "normal" ? { mixBlendMode: edit.blend as "normal" } : {}),
  };
}

const KEY = "ga.slantArt.v1";
const read = (): Record<string, SlantArtEdit> => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; } };
/** Novedades se encuadraba con una medida fija (`14cqh`) que ahora está en su corrimiento: lo que la persona guardó antes se corre lo mismo, una sola vez. */
const MIGRATION = "ga.slantArt.focus-fix";
const migrate = (saved: Record<string, SlantArtEdit>): Record<string, SlantArtEdit> => {
  try {
    if (localStorage.getItem(MIGRATION)) return saved;
    localStorage.setItem(MIGRATION, "1");
    const news = saved["game-access:news"];
    if (!news) return saved;
    const fixed = { ...saved, "game-access:news": { ...news, dy: news.dy + 24.22 } };
    localStorage.setItem(KEY, JSON.stringify(fixed));
    return fixed;
  } catch { return saved; }
};
let state = migrate(read());
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
export const savedSlantImageSources = (artKey: string): string[] => Object.entries(state)
  .flatMap(([key, edit]) => key.startsWith(`${artKey}:`) && edit.src ? [edit.src] : []);
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* sin lugar: el cambio vale hasta cerrar */ } };

export const useSlantArt = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => state, () => state);

/** `save: false` mientras se arrastra: se guarda al soltar. */
export function setSlantArt(key: string, patch: Partial<SlantArtEdit>, save = true) {
  state = { ...state, [key]: { ...(state[key] ?? { dx: 0, dy: 0, zoom: 1 }), ...patch } };
  emit();
  if (save) persist();
}

export function resetSlantArt(key: string) {
  const { [key]: _gone, ...rest } = state;
  state = rest;
  emit();
  persist();
}

/** Una foto de la persona, reducida para que entre en el almacenamiento del equipo. */
export async function imageToDataUrl(file: File, maxWidth = 1600): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * k); canvas.height = Math.round(bitmap.height * k);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.85);
}

/**
 * El fondo de la portada (el papel de atrás de las franjas): un degradé de dos colores que la persona elige en el modo de
 * edición. Se guarda en este equipo, por portada; sin elegir, vale el del sabor.
 */
export interface SlantBackground { from: string; to: string }
const BG_KEY = "ga.slantBg.v1";
const HEX = /^#[0-9a-f]{6}$/i;
const readBg = (): Record<string, SlantBackground> => {
  try {
    const raw = JSON.parse(localStorage.getItem(BG_KEY) ?? "{}") as Record<string, Partial<SlantBackground>>;
    return Object.fromEntries(Object.entries(raw).filter(([, bg]) => HEX.test(bg?.from ?? "") && HEX.test(bg?.to ?? "")) as [string, SlantBackground][]);
  } catch { return {}; }
};
let background = readBg();
const bgListeners = new Set<() => void>();

export const useSlantBackground = (artKey: string | undefined): SlantBackground | undefined =>
  useSyncExternalStore(listener => { bgListeners.add(listener); return () => { bgListeners.delete(listener); }; }, () => (artKey ? background[artKey] : undefined), () => undefined);

export function setSlantBackground(artKey: string, next: SlantBackground | null) {
  const { [artKey]: _gone, ...rest } = background;
  background = next ? { ...rest, [artKey]: next } : rest;
  bgListeners.forEach(listener => listener());
  try { localStorage.setItem(BG_KEY, JSON.stringify(background)); } catch { /* sin lugar: el cambio vale hasta cerrar */ }
}

/** Lo que había antes de empezar a editar la portada: «Cancelar» lo vuelve a poner (las fotos y el fondo se ven al instante). */
export interface SlantSnapshot { art: Record<string, SlantArtEdit>; background: Record<string, SlantBackground> }
export const snapshotSlant = (): SlantSnapshot => ({ art: state, background });
export function restoreSlant(snapshot: SlantSnapshot) {
  state = snapshot.art; background = snapshot.background;
  emit(); bgListeners.forEach(listener => listener());
  persist();
  try { localStorage.setItem(BG_KEY, JSON.stringify(background)); } catch { /* sin lugar */ }
}
