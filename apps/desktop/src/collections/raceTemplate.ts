/**
 * La **plantilla** de las barras diagonales (CollectionRace.tsx): lo que el jugador puede cambiar de ella. El género
 * del que salen los juegos, cuántas franjas hay, qué juego va en cada una, su imagen, color, número y texto, y unos
 * pocos ajustes de la vista. Los colores y las formas son listas cerradas: el sabor decide cómo se ve cada tono
 * (flavor-terminal.css) y la plantilla de medidas cada forma (base.css); acá solo se nombran.
 *
 * Una imagen es una de las que vienen con la aplicación (gallery.ts) o lo mismo que en las imágenes de un juego
 * (gameImages.tsx): un archivo de esta PC, una dirección web o, en la vista previa del navegador, la imagen misma
 * como dirección de datos.
 */
export const RACE_TONES = ["rojo", "azul", "ambar", "grafito", "verde", "violeta"] as const;
export type RaceTone = (typeof RACE_TONES)[number];
export const RACE_BARS = [3, 4, 5, 6, 7, 8] as const;
export type RaceBars = (typeof RACE_BARS)[number];
export const RACE_DEFAULT_BARS: RaceBars = 6;
export const RACE_SLANTS = ["straight", "soft", "normal", "strong"] as const;
export type RaceSlant = (typeof RACE_SLANTS)[number];
export const RACE_HEIGHTS = ["low", "normal", "tall"] as const;
export type RaceHeight = (typeof RACE_HEIGHTS)[number];
/** Lo que se puede apagar; sin guardar nada, todo está encendido. */
export const RACE_SWITCHES = ["emblem", "numbers", "store", "text", "reflect", "parallax"] as const;
export type RaceSwitch = (typeof RACE_SWITCHES)[number];

export interface RaceSlot { art?: string; tone?: RaceTone; number?: string; text?: string }
export type RaceSetup = Partial<Record<RaceSwitch, boolean>> & { slant?: RaceSlant; height?: RaceHeight; title?: string };
export interface RaceTemplate {
  bars?: RaceBars;
  /** El género (id de libraryGenres.ts) con el que se filtra la lista al elegir juegos. */
  genre?: string;
  /** El juego de cada franja, en orden, por `gameKey`; `null` es una franja sin asignar. */
  stripes?: ReadonlyArray<number | null>;
  /** Por `gameKey`. */
  games?: Readonly<Record<string, RaceSlot>>;
  setup?: RaceSetup;
}

const oneOf = <T,>(list: readonly T[], value: unknown): T | undefined =>
  (list as readonly unknown[]).includes(value) ? value as T : undefined;
const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);

function readSetup(raw: unknown): RaceSetup | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const from = raw as Record<string, unknown>;
  const setup: RaceSetup = { slant: oneOf(RACE_SLANTS, from.slant), height: oneOf(RACE_HEIGHTS, from.height), title: text(from.title)?.slice(0, 60) };
  for (const key of RACE_SWITCHES) if (typeof from[key] === "boolean") setup[key] = from[key] as boolean;
  return setup;
}

/** Lo guardado, leído con desconfianza: lo que no se entiende se descarta y queda lo de fábrica. */
export function readRaceTemplate(raw: unknown): RaceTemplate | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const from = raw as Record<string, unknown>;
  const games: Record<string, RaceSlot> = {};
  for (const [key, value] of Object.entries((from.games ?? {}) as Record<string, Record<string, unknown>>)) {
    games[key] = { art: text(value?.art), tone: oneOf(RACE_TONES, value?.tone), number: text(value?.number)?.slice(0, 3), text: text(value?.text)?.slice(0, 400) };
  }
  const stripes = Array.isArray(from.stripes)
    ? from.stripes.slice(0, RACE_BARS[RACE_BARS.length - 1]).map(key => (typeof key === "number" ? key : null)) : undefined;
  return { bars: oneOf(RACE_BARS, from.bars), genre: text(from.genre), stripes, games, setup: readSetup(from.setup) };
}

/** El color y el número de una franja: los elegidos y, si no, los que le tocan por su lugar. */
export const raceLook = (template: RaceTemplate | undefined, key: number, place: number) => {
  const slot = template?.games?.[key];
  return {
    art: slot?.art,
    text: slot?.text,
    tone: slot?.tone ?? RACE_TONES[place % RACE_TONES.length],
    number: slot?.number ?? String(place + 1),
  };
};

/** Las franjas de la plantilla, una por lugar, con el juego asignado o vacías. */
export const raceStripes = (template: RaceTemplate | undefined): Array<number | null> =>
  Array.from({ length: template?.bars ?? RACE_DEFAULT_BARS }, (_, place) => template?.stripes?.[place] ?? null);

/** Pone un juego en una franja. Si ya estaba en otra, las dos intercambian lo que tenían. */
export function assignStripe(template: RaceTemplate, place: number, key: number | null): RaceTemplate {
  const stripes = raceStripes(template);
  const from = key === null ? -1 : stripes.indexOf(key);
  if (from >= 0) stripes[from] = stripes[place];
  stripes[place] = key;
  // Lo asignado en franjas que hoy no se ven se conserva, salvo el juego que se acaba de poner.
  const hidden = (template.stripes ?? []).slice(stripes.length).map(other => (other === key ? null : other));
  return { ...template, stripes: [...stripes, ...hidden] };
}
