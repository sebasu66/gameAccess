import { useEffect, useState } from "react";
import type { NavigationPlaceId } from "./navigationTree";

/**
 * La paleta de la aplicación (Seba, 2026-11-26). **Los colores por modo ya no existen**: antes cada modo traía el
 * suyo fijo en el sabor —el ámbar del catálogo, el rojo de la librería, el celeste, el verde menta— y de ahí salía
 * todo el resalte de la aplicación. Ahora manda la paleta.
 *
 * Una paleta son **dos degradés**: el del **fondo** y el del **resalte**. El fondo pinta toda la aplicación de un
 * solo difuminado; el resalte es el color con el que se dibuja lo que está elegido, lo que está activo y los bordes.
 *
 * **Por ámbito**: la aplicación entera, la ficha de juego, y cada vista y cada colección del modo Jugar. El ámbito
 * que no tiene paleta propia usa la de la aplicación. Cualquiera de ellas se puede **aplicar a todo** con un botón,
 * que la copia al ámbito de la aplicación.
 *
 * **La barra de navegación va aparte**: cada lugar tiene su color, elegible uno por uno, porque ahí el color no es
 * decoración sino lo que dice de qué lugar es cada fila.
 *
 * Se guarda como el resto de Apariencia: en el almacenamiento local, aplicada al momento y avisada con un evento.
 */

export const PALETTE_EVENT = "gameaccess:palette-changed";
export const PALETTE_KEY = "gameaccess:palette:v1";

export interface Gradient { from: string; to: string }
export interface Palette { background: Gradient; highlight: Gradient }

/** Los ámbitos fijos. Las vistas de Jugar son `play:<sección>` y las colecciones, `collection:<id>`. */
export const APP_SCOPE = "app";
export const DETAIL_SCOPE = "gameDetail";
export const playScope = (section: string) => `play:${section}`;
export const collectionScope = (id: string) => `collection:${id}`;

export interface PaletteLook {
  /** Siempre tiene al menos el ámbito de la aplicación. El resto hereda de él. */
  scopes: Record<string, Palette>;
  /** El color de cada lugar de la barra. Un lugar sin color usa el del resalte de la aplicación. */
  nav: Partial<Record<NavigationPlaceId, string>>;
}

/** La de fábrica: pantalla de fósforo ámbar, con el centro más claro que los bordes. */
export const DEFAULT_PALETTE: Palette = {
  background: { from: "#3a2615", to: "#140d08" },
  highlight: { from: "#f0a93c", to: "#c1591b" },
};

/** Los colores de la barra de fábrica. Jugar en verde: es a donde el jugador vuelve siempre. */
export const DEFAULT_NAV_COLORS: Record<NavigationPlaceId, string> = {
  play: "#5ec26a",
  explore: "#e8a33d",
  manage: "#4f9bd8",
  gameAccess: "#9b7bd4",
  settings: "#d8884f",
};

export const DEFAULT_PALETTE_LOOK: PaletteLook = { scopes: { [APP_SCOPE]: DEFAULT_PALETTE }, nav: {} };

/** Paletas armadas, para elegir de una lista en vez de tocar cuatro colores. */
export const READY_PALETTES: { id: string; background: Gradient; highlight: Gradient }[] = [
  { id: "hercules", background: { from: "#3a2615", to: "#140d08" }, highlight: { from: "#f0a93c", to: "#c1591b" } },
  { id: "fosforo", background: { from: "#12240f", to: "#060d05" }, highlight: { from: "#8fe36a", to: "#2f8f3c" } },
  { id: "plasma", background: { from: "#241233", to: "#0c0612" }, highlight: { from: "#d98bff", to: "#7a3ed8" } },
  { id: "acero", background: { from: "#1a2228", to: "#0a0e11" }, highlight: { from: "#8fc4e8", to: "#3f7fb0" } },
  { id: "brasa", background: { from: "#2b1212", to: "#120707" }, highlight: { from: "#ff9d5c", to: "#c43a1c" } },
  { id: "tinta", background: { from: "#141821", to: "#070a0e" }, highlight: { from: "#e8e2d2", to: "#9a9282" } },
];

const HEX = /^#[0-9a-f]{6}$/i;
const color = (value: unknown, fallback: string) => typeof value === "string" && HEX.test(value) ? value : fallback;
const gradient = (value: unknown, fallback: Gradient): Gradient => {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return { from: color(raw.from, fallback.from), to: color(raw.to, fallback.to) };
};
const palette = (value: unknown, fallback: Palette): Palette => {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return { background: gradient(raw.background, fallback.background), highlight: gradient(raw.highlight, fallback.highlight) };
};

export function normalizePalette(value: unknown): PaletteLook {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const scopes = raw.scopes && typeof raw.scopes === "object" ? raw.scopes as Record<string, unknown> : {};
  const out: Record<string, Palette> = { [APP_SCOPE]: palette(scopes[APP_SCOPE], DEFAULT_PALETTE) };
  for (const [scope, value] of Object.entries(scopes)) {
    if (scope !== APP_SCOPE) out[scope] = palette(value, out[APP_SCOPE]);
  }
  const nav: PaletteLook["nav"] = {};
  const rawNav = raw.nav && typeof raw.nav === "object" ? raw.nav as Record<string, unknown> : {};
  for (const place of Object.keys(DEFAULT_NAV_COLORS) as NavigationPlaceId[]) {
    const chosen = rawNav[place];
    if (typeof chosen === "string" && HEX.test(chosen)) nav[place] = chosen;
  }
  return { scopes: out, nav };
}

/** La paleta de un ámbito, o la de la aplicación si ese ámbito no tiene una propia. */
export const paletteFor = (look: PaletteLook, scope: string): Palette => look.scopes[scope] ?? look.scopes[APP_SCOPE];

/**
 * Las variables que escribe una paleta. El fondo son los dos extremos del difuminado; el resalte da el color de
 * modo y el acento, que es lo que pinta bordes, fichas, botones y lo elegido en toda la aplicación.
 */
export function paletteVariables(chosen: Palette): Record<string, string> {
  return {
    "--ga-app-center": chosen.background.from,
    "--ga-app-edge": chosen.background.to,
    "--ga-mode-start": chosen.highlight.from,
    "--ga-mode-end": chosen.highlight.to,
    "--ga-mode": chosen.highlight.from,
    "--ga-mode-acc": chosen.highlight.to,
    "--ga-accent": chosen.highlight.from,
  };
}

/** El color de cada lugar de la barra: el elegido, o el de fábrica. */
export const navColor = (look: PaletteLook, place: NavigationPlaceId): string => look.nav[place] ?? DEFAULT_NAV_COLORS[place];

export function loadPalette(): PaletteLook {
  try { return normalizePalette(JSON.parse(localStorage.getItem(PALETTE_KEY) || "null")); }
  catch { return normalizePalette(null); }
}

export function savePalette(look: PaletteLook): void {
  const clean = normalizePalette(look);
  try { localStorage.setItem(PALETTE_KEY, JSON.stringify(clean)); } catch { /* esta sesión nomás */ }
  window.dispatchEvent(new CustomEvent(PALETTE_EVENT));
}

export function usePaletteLook(): PaletteLook {
  const [look, setLook] = useState(loadPalette);
  useEffect(() => {
    const read = () => setLook(loadPalette());
    window.addEventListener(PALETTE_EVENT, read);
    return () => window.removeEventListener(PALETTE_EVENT, read);
  }, []);
  return look;
}
