/**
 * El **slider** de juegos de una colección con mosaico (Seba, 2026-12-05): en vez de la grilla de siempre, los juegos son
 * imágenes grandes que se abren al tocarlas, entre el banner y las columnas. Tres formas, todas con la misma personalización:
 * barras diagonales (como «Carreras», con el banner arriba), palitos verticales rectos (para columnas rectas a los costados,
 * como las franjas de la página de Game Access) y franjas horizontales (con la imagen apaisada). Lo guarda
 * `mosaic.grid.view` y `mosaic.grid.slider`; el diseño en JSON lo trae igual.
 *
 * Se personaliza en tres niveles: **la imagen de cada juego** (escala y posición, cerrada y abierta), **la grilla** (transición,
 * alto, qué se muestra del juego abierto y dónde) y **el contenedor** (su fondo).
 */
export const GRID_VIEWS = ["grid", "diagonal", "vertical", "horizontal"] as const;
export type GridView = (typeof GRID_VIEWS)[number];
export const SLIDER_ARTS = ["wide", "cover"] as const;
export type SliderArt = (typeof SLIDER_ARTS)[number];
/** How the bar goes from narrow to open: `grow` eases, `spring` overshoots a little, `fade` keeps the size and only the picture and the info change, `none` is instant. */
export const SLIDER_TRANSITIONS = ["grow", "spring", "fade", "none"] as const;
export type SliderTransition = (typeof SLIDER_TRANSITIONS)[number];
/** Where a piece of the open bar goes (vertically; the bar is narrow, so it always fills the width). */
export const SLIDER_PLACES = ["top", "center", "bottom"] as const;
export type SliderPlace = (typeof SLIDER_PLACES)[number];
export const SLIDER_PARTS = ["logo", "icon", "text", "buttons"] as const;
export type SliderPartName = (typeof SLIDER_PARTS)[number];
export interface SliderPart { show: boolean; at: SliderPlace }
/** The container's background: nothing, a texture, a gradient of two colours, a gradient from the open game's own colours, or its reflection (like Racing). */
export const SLIDER_BACKS = ["none", "texture", "gradient", "game", "reflect"] as const;
export type SliderBackKind = (typeof SLIDER_BACKS)[number];
export const SLIDER_TEXTURES = ["stripes", "dots", "grid", "carbon"] as const;
export type SliderTexture = (typeof SLIDER_TEXTURES)[number];
export interface SliderBack { kind: SliderBackKind; texture: SliderTexture; color: string; color2: string; angle: number; /** 0–100: how strong the texture / the reflection is. */ strength: number }
/** A picture inside its bar: where it is centred (0–100 %, 50 is the middle) and how much it is enlarged (1 fills the bar). */
export interface SliderFit { x: number; y: number; scale: number }
export interface SliderFits { closed: SliderFit; open: SliderFit }

export interface SliderSettings {
  /** Tilt in degrees (negative leans the other way): the bars lean sideways (diagonal, vertical) or up (horizontal). */
  slant: number;
  /** Space between bars, in % of the shorter side of the area. */
  gap: number;
  /** How many times wider (taller, in horizontal) the open bar is than the others. */
  open: number;
  /** How many bars show at once; the arrows page through the rest. */
  count: number;
  /** `wide`: the landscape picture of the game; `cover`: its portrait cover (a cover set for this collection wins). */
  art: SliderArt;
  /** The height of the whole slider, in % of the space it has (the rest is left empty, so the container's background shows). */
  height: number;
  transition: SliderTransition;
  /** The number on each closed bar, and the name. */
  labels: boolean;
  /** What the open bar shows: the logo, the game's icon, the description and the buttons, each in its place. */
  logo: SliderPart; icon: SliderPart; text: SliderPart; buttons: SliderPart;
  /** The picture drifts a little against the pointer. */
  parallax: boolean;
  back: SliderBack;
  /** How every picture sits, closed and open, unless the game has its own (`fits`). */
  fit: SliderFits;
  /** A game's own fit, by app id. */
  fits: Record<string, Partial<SliderFits>>;
}

const part = (show: boolean, at: SliderPlace): SliderPart => ({ show, at });
/** How far a picture can be shrunk inside its bar: 1 fills the bar, less shows more of the picture with the bar's background around it. */
export const MIN_FIT_SCALE = 0.2;
export const FIT_REST: SliderFit = { x: 50, y: 50, scale: 1 };
const base = (over: Partial<SliderSettings>): SliderSettings => ({
  slant: 0, gap: 1, open: 4, count: 6, art: "wide", height: 100, transition: "grow", labels: true,
  logo: part(true, "top"), icon: part(false, "top"), text: part(true, "center"), buttons: part(true, "bottom"),
  parallax: true, back: { kind: "none", texture: "stripes", color: "#1a1d24", color2: "#07090d", angle: 180, strength: 60 },
  fit: { closed: { ...FIT_REST }, open: { ...FIT_REST } }, fits: {}, ...over,
});
/** Diagonal leans (the page has a banner above, as Racing); vertical and horizontal are straight, for straight columns at the sides. */
export const SLIDER_DEFAULTS: Record<Exclude<GridView, "grid">, SliderSettings> = {
  diagonal: base({ slant: 14, open: 4.6, art: "wide", back: { kind: "reflect", texture: "stripes", color: "#1a1d24", color2: "#07090d", angle: 180, strength: 60 } }),
  vertical: base({ gap: 1.5, open: 3.5, count: 7, art: "cover" }),
  horizontal: base({ open: 4, count: 5, art: "wide" }),
};

const num = (value: unknown, min: number, max: number, fallback: number) => typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const flag = (value: unknown, fallback: boolean) => typeof value === "boolean" ? value : fallback;
const one = <T extends string>(list: readonly T[], value: unknown, fallback: T): T => (list as readonly unknown[]).includes(value) ? value as T : fallback;
const color = (value: unknown, fallback: string) => typeof value === "string" && /^#[0-9a-f]{3,8}$/i.test(value) ? value : fallback;
const record = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, unknown>;

const readFit = (raw: unknown, fallback: SliderFit): SliderFit => {
  const from = record(raw);
  return { x: num(from.x, 0, 100, fallback.x), y: num(from.y, 0, 100, fallback.y), scale: num(from.scale, MIN_FIT_SCALE, 4, fallback.scale) };
};
const readPart = (raw: unknown, fallback: SliderPart, legacyShow: boolean): SliderPart => {
  const from = record(raw);
  return { show: flag(from.show, fallback.show && legacyShow), at: one(SLIDER_PLACES, from.at, fallback.at) };
};

/** What is saved or sent by an AI, read with suspicion; what is missing takes the form's own default. */
export function readSlider(raw: unknown, view: GridView): SliderSettings | undefined {
  if (view === "grid") return undefined;
  const def = SLIDER_DEFAULTS[view];
  const from = record(raw);
  // Before the parts there was one switch for all the info of the open bar.
  const legacy = flag(from.info, true);
  const back = record(from.back);
  const fit = record(from.fit);
  const fits: Record<string, Partial<SliderFits>> = {};
  for (const [key, value] of Object.entries(record(from.fits))) {
    if (!/^\d+$/.test(key)) continue;
    const own = record(value);
    const entry: Partial<SliderFits> = {};
    if (own.closed) entry.closed = readFit(own.closed, FIT_REST);
    if (own.open) entry.open = readFit(own.open, FIT_REST);
    if (entry.closed || entry.open) fits[key] = entry;
  }
  return {
    slant: num(from.slant, -30, 30, def.slant), gap: num(from.gap, 0, 8, def.gap), open: num(from.open, 1, 10, def.open),
    count: Math.round(num(from.count, 2, 10, def.count)), art: one(SLIDER_ARTS, from.art, def.art),
    height: num(from.height, 30, 100, def.height), transition: one(SLIDER_TRANSITIONS, from.transition, def.transition),
    labels: flag(from.labels, def.labels),
    logo: readPart(from.logo, def.logo, legacy), icon: readPart(from.icon, def.icon, legacy), text: readPart(from.text, def.text, legacy), buttons: readPart(from.buttons, def.buttons, legacy),
    parallax: flag(from.parallax, def.parallax),
    back: {
      kind: one(SLIDER_BACKS, back.kind, def.back.kind), texture: one(SLIDER_TEXTURES, back.texture, def.back.texture),
      color: color(back.color, def.back.color), color2: color(back.color2, def.back.color2), angle: num(back.angle, 0, 360, def.back.angle), strength: num(back.strength, 0, 100, def.back.strength),
    },
    fit: { closed: readFit(fit.closed, FIT_REST), open: readFit(fit.open, FIT_REST) },
    fits,
  };
}

/** The fit one game gets, closed or open: its own, else the slider's. */
export const fitOf = (slider: SliderSettings, appId: number | undefined, state: keyof SliderFits): SliderFit =>
  (appId !== undefined ? slider.fits[String(appId)]?.[state] : undefined) ?? slider.fit[state];

export const readGridView = (raw: unknown): GridView => GRID_VIEWS.includes(raw as GridView) ? raw as GridView : "grid";
