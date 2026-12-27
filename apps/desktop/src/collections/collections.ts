import { useSyncExternalStore } from "react";
import { genreConceptIds } from "../libraryGenres";
import type { CatalogGame } from "../types";
import { EMPTY_ADORN, newLayer, readAdorn, type Adorn } from "../adorn/adorn";
import { NO_BACKGROUND } from "./parts/background";
import { FRAME_SIZE, framePictures, newFrame, readFrame, type Frame } from "./parts/frame";
import { readGridView, readSlider, type GridView, type SliderSettings } from "./slider";
import { readIntro, type IntroStep } from "./intro";
import { readRaceTemplate, type RaceBars, type RaceTemplate } from "./raceTemplate";

/**
 * Las colecciones del jugador (vault/Colecciones.md): una forma propia de mirar los juegos, con su nombre y los
 * juegos que le asignó. **Cada una es una página hermana de la grilla, los mazos y la colmena** dentro de Jugar, y
 * «+ colección» es otra: la aplicación siempre está en una página y el menú tiene que coincidir con eso
 * (Seba, 2026-11-27).
 *
 * Esto es la **capa local**, la que el jugador arma a mano: la de dos capas que describe la nota, donde el paquete
 * importado trae la plantilla, el arte y opcionalmente sus juegos, y lo del jugador suma y resta encima. El
 * importador, el validador y las plantillas del paquete todavía no existen; cuando lleguen, se guardan al lado de
 * esto y una colección pasa a tener, además, de dónde salió.
 */

/** Cómo se nombra un juego acá: por su número de Steam si lo tiene, y si no, por el de la ficha. */
export const gameKey = (game: CatalogGame): number => game.app_id ?? game.id;

/**
 * Las distribuciones que puede tener una colección (vault/Colecciones.md, «plantilla»). Es una **lista cerrada**: un
 * paquete elige una de éstas, no trae la suya, que es lo que permitiría taparle la ventana a la aplicación.
 *
 * Son las cinco maquetas que ya están en el repositorio, `examples/colecciones` (Encargo 2 de la nota): mosaico,
 * barras diagonales, fila horizontal, mazos y estante. **Todavía se dibujan todas como el mosaico**: traerlas de
 * esas maquetas es el trabajo que sigue.
 */
export const COLLECTION_LAYOUTS = ["mosaico", "carreras", "portada", "domo", "arco", "fila", "mazos", "estante", "rocola"] as const;
export type CollectionLayout = (typeof COLLECTION_LAYOUTS)[number];
/**
 * Las que se ofrecen al crear una colección: las que de verdad se dibujan y sirven para cualquier juego. Fila y mazos
 * siguen en el modelo (lo guardado no se pierde) pero no se ofrecen hasta que existan (Seba, 2026-12-05). Miniaturas
 * (`arco`) y la librería arcana (`estante`) son plantillas hechas a medida: vienen incluidas y solo se les cambian
 * los juegos, no se crean nuevas (Seba, 2026-12-10).
 */
export const OFFERED_LAYOUTS: readonly CollectionLayout[] = ["mosaico", "carreras", "portada", "domo", "rocola"];
/** Un layout con una pieza grande por juego no admite más de siete; los de grilla, muchos más. Nunca menos de tres. */
export const LAYOUT_RULES: Record<CollectionLayout, { min: number; max: number }> = {
  mosaico: { min: 3, max: 100 }, domo: { min: 3, max: 40 }, mazos: { min: 3, max: 60 }, fila: { min: 3, max: 40 }, estante: { min: 3, max: 40 },
  carreras: { min: 3, max: 8 }, portada: { min: 3, max: 8 },
  // Once figuras por página; con más, se pasa de página.
  arco: { min: 3, max: 33 },
  // Sin juegos elegidos muestra toda la biblioteca, repartida por género.
  rocola: { min: 0, max: 500 },
};
/** Si el layout muestra un juego por pieza grande (barras, portada): ahí se elige cuál va en cada franja. */
export const isStripeLayout = (layout: CollectionLayout) => layout === "carreras" || layout === "portada";
/** Los que se arman juego por juego: se editan en el inspector de piezas (inspector/PiecesInspector.tsx). */
export const hasPieces = (layout: CollectionLayout) => isStripeLayout(layout) || layout === "arco" || layout === "estante";
/** Los layouts que admiten el panel del costado: todos menos la portada de franjas, que ya ocupa todo el ancho. */
export const layoutAllowsPanel = (layout: CollectionLayout) => layout === "mosaico";

/**
 * Las partes (widgets) de cada layout (Seba, 2026-12-05): cada una ocupa un lugar de la página y tiene sus ajustes
 * (`parts`: lo que abre su engranaje). Al crear una colección se dibujan como marcos de color, sin juegos todavía.
 */
export interface LayoutWidget { id: "banner" | "grid" | "stripes" | "wall" | "side" | "figures" | "dials"; parts: readonly CollectionPart[]; optional?: boolean }
export const LAYOUT_WIDGETS: Record<CollectionLayout, readonly LayoutWidget[]> = {
  mosaico: [{ id: "grid", parts: ["grid", "games"] }, { id: "side", parts: ["panel"], optional: true }],
  carreras: [{ id: "banner", parts: ["banner"] }, { id: "stripes", parts: ["stripes", "games"] }],
  portada: [{ id: "stripes", parts: ["stripes", "games"] }],
  domo: [{ id: "wall", parts: ["grid", "games"] }],
  arco: [{ id: "figures", parts: ["games"] }],
  fila: [{ id: "grid", parts: ["games"] }], mazos: [{ id: "grid", parts: ["games"] }], estante: [{ id: "figures", parts: ["games"] }],
  rocola: [{ id: "dials", parts: ["games"] }],
};
const isLayout = (value: unknown): value is CollectionLayout => (COLLECTION_LAYOUTS as readonly unknown[]).includes(value);

export interface Collection {
  id: string;
  name: string;
  /** Los juegos que el jugador le puso, por `gameKey`. */
  games: readonly number[];
  /** Cómo se dibuja: una de las cinco maquetas. */
  layout: CollectionLayout;
  /**
   * El panel vertical alto a la izquierda —el que antes usaba la navegación de escena—, con la imagen del jugador,
   * su humo y el nombre escrito de abajo hacia arriba. Es una opción aparte de la distribución (Seba, 2026-11-27).
   */
  panel?: boolean;
  /** Mostrar también los juegos elegidos que el jugador no tiene (missingGames.ts); sin esto se ocultan. */
  missing?: boolean;
  /** Un género entero (id de libraryGenres.ts): sus juegos se suman solos a los elegidos a mano. */
  genre?: string;
  /** Se está armando en la página «Nueva colección»: no se lista ni se abre hasta que se termina. */
  draft?: boolean;
  /** La página con la que abre la aplicación: una sola colección a la vez (setCollectionHome). */
  home?: boolean;
  /** El personaje del panel, de los que vienen con la aplicación (characters.ts). */
  character?: string;
  /** Una imagen propia para el panel, tal como la eligió el jugador (una dirección de datos); le gana al personaje. */
  art?: string;
  /** La plantilla de las barras diagonales (raceTemplate.ts). */
  race?: RaceTemplate;
  /** Portadas propias de esta colección, por `gameKey`: una dirección, un archivo o una imagen (`gallery:`, `asset:`). Solo valen dentro de ella. */
  covers?: Record<string, string>;
  /** Cómo quedó cada miniatura (vista «miniaturas»), por `gameKey`; lo que no está, sale solo. */
  figures?: Record<string, FigureSetup>;
  /** Las partes del mosaico (banner, columnas y grilla); sin esto, la grilla sola. */
  mosaic?: MosaicSettings;
  /** Las opciones de la grilla (mosaico y domo). */
  grid?: CollectionGrid;
  /** Los adornos animados del jugador (adorn/adorn.ts): el del banner y el del panel del costado. */
  adorn?: Partial<Record<AdornSlot, Adorn>>;
}
export type AdornSlot = "banner" | "side";
/** Los ajustes de una miniatura: oculta, corrida a un costado, en qué fila, cuánto más grande o chica y con qué figura. */
export interface FigureSetup { hidden?: boolean; shift?: number; row?: "front" | "back"; size?: number; art?: string }
/** Hasta dónde se puede mover y agrandar: dentro de esto las figuras no tapan el frente del arco ni se salen. */
export const FIGURE_LIMITS = { shift: 12, minSize: .8, maxSize: 1.15 };

/**
 * El mosaico es flexible (Seba, 2026-12-05): un banner arriba, una columna a la izquierda y otra a la derecha, todos
 * opcionales, y la grilla en el centro. Cada parte lleva sus propiedades (título, imagen); la grilla, cómo se arma
 * (común o de evento) y su fondo (ninguno, el del juego elegido o una imagen).
 */
export const MOSAIC_PARTS = ["banner", "left", "right", "grid"] as const;
export type MosaicPart = (typeof MOSAIC_PARTS)[number];
export type MosaicSide = Frame;
export interface MosaicSettings {
  banner: MosaicSide; left: MosaicSide; right: MosaicSide;
  grid: { kind: "regular" | "event"; bg: "none" | "game" | "image"; art?: string; /** Cómo se muestran los juegos: la grilla o un slider (slider.ts). */ view?: GridView; slider?: SliderSettings };
  /** La entrada de la página: una línea de tiempo de pasos (intro.ts). */
  intro?: IntroStep[];
}
/**
 * Un mosaico nuevo viene **con sus componentes ya puestos** (Seba, 2026-12-05): cada marco con un fondo, una imagen y un
 * título, para editarlos —no para tener que agregarlos—. La imagen vacía se ve como un hueco marcado mientras se edita.
 */
const standardFrame = (title: string, side: boolean): Frame => ({
  on: true, size: side ? FRAME_SIZE.side.fallback : FRAME_SIZE.banner.fallback, border: { show: false, color: "#ffffff", width: 1 }, bg: { ...NO_BACKGROUND, kind: "gradient" },
  adorn: { ...EMPTY_ADORN, layers: [
    newLayer("image", { id: "image", x: 50, y: side ? 40 : 50, size: side ? 70 : 10, depth: 30 }),
    newLayer("text", { id: "title", text: title, x: 50, y: side ? 88 : 50, size: side ? 6 : 16, depth: 70 }),
  ] },
});
export const newMosaic = (title: string, columnTitle: string): MosaicSettings => ({
  banner: standardFrame(title, false), left: standardFrame(columnTitle, true), right: standardFrame(columnTitle, true), grid: { kind: "regular", bg: "none" },
});
/** El mismo mosaico con otro título en el banner (el nombre que se le puso a la colección). */
export const mosaicTitled = (mosaic: MosaicSettings, title: string): MosaicSettings => ({
  ...mosaic, banner: { ...mosaic.banner, adorn: { ...mosaic.banner.adorn, layers: mosaic.banner.adorn.layers.map(layer => layer.id === "title" ? { ...layer, text: title } : layer) } },
});
/** Lo guardado antes de que existiera esto: la grilla sola, sin ninguna parte opcional. */
export const BARE_MOSAIC: MosaicSettings = { banner: newFrame(false, FRAME_SIZE.banner.fallback), left: newFrame(false), right: newFrame(false), grid: { kind: "regular", bg: "none" } };
export const readMosaic = (raw: unknown): MosaicSettings | undefined => {
  if (!raw || typeof raw !== "object") return undefined;
  const from = raw as Record<string, any>;
  return {
    banner: readFrame(from.banner, false, "banner"), left: readFrame(from.left, false), right: readFrame(from.right, false),
    grid: { kind: from.grid?.kind === "event" ? "event" : "regular", bg: from.grid?.bg === "game" || from.grid?.bg === "image" ? from.grid.bg : "none", art: typeof from.grid?.art === "string" ? from.grid.art : undefined, ...gridView(from.grid) },
    intro: readIntro(from.intro),
  };
};
export const mosaicOf = (collection: Pick<Collection, "mosaic">): MosaicSettings => collection.mosaic ?? BARE_MOSAIC;

/** Las opciones de una grilla (mosaico, domo): el orden, el tamaño de las portadas y qué imagen se muestra. */
export const GRID_ORDERS = ["added", "az", "za"] as const;
export const GRID_SIZES = ["s", "m", "l"] as const;
export const GRID_ARTS = ["cover", "wide"] as const;
export interface CollectionGrid { order: (typeof GRID_ORDERS)[number]; size: (typeof GRID_SIZES)[number]; art: (typeof GRID_ARTS)[number] }
export const DEFAULT_GRID: CollectionGrid = { order: "added", size: "m", art: "cover" };
const oneOfGrid = <T extends string>(list: readonly T[], value: unknown, fallback: T): T => (list as readonly unknown[]).includes(value) ? value as T : fallback;
export const readGrid = (raw: unknown): CollectionGrid => {
  const from = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { order: oneOfGrid(GRID_ORDERS, from.order, "added"), size: oneOfGrid(GRID_SIZES, from.size, "m"), art: oneOfGrid(GRID_ARTS, from.art, "cover") };
};
/** Las grillas con estas opciones: las que dibujan una portada por juego sin más. */
export const layoutHasGrid = (layout: CollectionLayout) => layout === "mosaico" || layout === "domo";

const STORE = "gameaccess:colecciones";
/** El prefijo con el que una colección aparece como sección del árbol: `col:<id>`. */
export const COLLECTION_PREFIX = "col:";
export const collectionSectionId = (id: string) => `${COLLECTION_PREFIX}${id}`;
export const collectionOfSection = (section: string) =>
  section.startsWith(COLLECTION_PREFIX) ? section.slice(COLLECTION_PREFIX.length) : null;

let collections: readonly Collection[] = read();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
/** Guarda y avisa. Devuelve si se pudo guardar: sin lugar en el navegador, lo de esta sesión igual anda. */
const changed = (): boolean => {
  let kept = true;
  try { localStorage.setItem(STORE, JSON.stringify(collections)); } catch { kept = false; }
  listeners.forEach(listener => listener());
  return kept;
};

function read(): readonly Collection[] {
  try {
    const raw = localStorage.getItem(STORE);
    const list = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(list)) return [];
    return list
      .filter(item => item && typeof item.id === "string" && typeof item.name === "string")
      .map(item => ({
        id: item.id, name: item.name,
        games: Array.isArray(item.games) ? item.games.filter((n: unknown) => typeof n === "number") : [],
        layout: isLayout(item.layout) ? item.layout : "mosaico",
        panel: item.panel === true,
        home: item.home === true,
        draft: item.draft === true ? true : undefined,
        missing: item.missing === true ? true : undefined,
        genre: typeof item.genre === "string" && item.genre ? item.genre : undefined,
        character: typeof item.character === "string" ? item.character : undefined,
        art: typeof item.art === "string" ? item.art : undefined,
        race: readRaceTemplate(item.race),
        covers: readCovers(item.covers),
        figures: readFigures(item.figures),
        grid: item.grid ? readGrid(item.grid) : undefined,
        mosaic: readMosaic(item.mosaic),
        adorn: { banner: readAdorn(item.adorn?.banner), side: readAdorn(item.adorn?.side) },
      }));
  } catch { return []; }
}

export const getCollections = () => collections;
// Son `function` y no `const`: `read()` corre al cargar el módulo, antes de llegar a estas líneas.
function gridView(raw: any): { view?: GridView; slider?: SliderSettings } {
  const view = readGridView(raw?.view);
  return view === "grid" ? {} : { view, slider: readSlider(raw?.slider, view) };
}
function readCovers(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const found = Object.entries(raw as Record<string, unknown>).filter(([key, value]) => /^\d+$/.test(key) && typeof value === "string" && value.trim() && value.length <= 600_000).map(([key, value]) => [key, (value as string).trim()] as const);
  return found.length ? Object.fromEntries(found) : undefined;
}
function readFigures(raw: unknown): Record<string, FigureSetup> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const within = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : undefined;
  const found = Object.entries(raw as Record<string, any>).filter(([key, value]) => /^\d+$/.test(key) && value && typeof value === "object").map(([key, value]) => [key, {
    hidden: value.hidden === true ? true : undefined,
    shift: within(value.shift, -12, 12),
    row: value.row === "front" || value.row === "back" ? value.row : undefined,
    size: within(value.size, .8, 1.15),
    art: typeof value.art === "string" && value.art ? value.art : undefined,
  } as FigureSetup] as const);
  return found.length ? Object.fromEntries(found) : undefined;
}
export const useCollections = () => useSyncExternalStore(subscribe, getCollections, getCollections);
export const findCollection = (id: string) => collections.find(item => item.id === id);

/** Una colección nueva. El identificador sale del nombre, y si ya está, se le suma un número. */
export function createCollection(name: string, games: readonly number[] = [], options: { layout?: CollectionLayout; panel?: boolean; draft?: boolean; mosaic?: MosaicSettings } = {}): Collection {
  const base = name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "coleccion";
  let id = base;
  for (let n = 2; collections.some(item => item.id === id); n++) id = `${base}-${n}`;
  const layout = options.layout ?? "mosaico";
  const made: Collection = {
    id, name: name.trim(), layout, games: games.slice(0, LAYOUT_RULES[layout].max),
    panel: options.panel === true && layoutAllowsPanel(layout),
    ...(options.draft ? { draft: true } : {}),
    ...(layout === "mosaico" && options.mosaic ? { mosaic: options.mosaic } : {}),
  };
  // Una franja por juego elegido: sin esto las barras mostrarían solo las 6 de siempre.
  if (isStripeLayout(layout)) made.race = { bars: Math.min(8, Math.max(3, made.games.length)) as RaceBars };
  collections = [...collections, made];
  changed();
  return made;
}

/** Suma colecciones ya armadas (included.ts); una que ya está no se toca. Devuelve si se pudieron guardar. */
export function addCollections(list: readonly Collection[]): boolean {
  const have = new Set(collections.map(item => item.id));
  collections = [...collections, ...list.filter(item => !have.has(item.id))];
  return changed();
}

/** Termina de armar una colección: desde ahora se lista y se puede abrir. */
export function finishCollection(id: string, name: string): void {
  collections = collections.map(item => { if (item.id !== id) return item; const { draft: _draft, ...rest } = item; return { ...rest, name: name.trim() || item.name }; });
  changed();
}

/** Borra lo que quedó a medio armar (se salió de «Nueva colección» sin terminar). */
export function discardDrafts(): void {
  if (!collections.some(item => item.draft)) return;
  collections = collections.filter(item => !item.draft);
  changed();
}

/** La colección que abre la aplicación, si hay una (se marca en sus ajustes). */
export const homeCollection = (): Collection | undefined => collections.find(item => item.home === true);

/** Pone (o saca, con `undefined`) la portada que esta colección le da a un juego; la ficha general no cambia. */
export function setCollectionCover(id: string, game: number, cover: string | undefined): boolean {
  const target = collections.find(item => item.id === id);
  if (!target) return false;
  const { [String(game)]: _old, ...rest } = target.covers ?? {};
  const covers = cover?.trim() ? { ...rest, [String(game)]: cover.trim() } : rest;
  collections = collections.map(item => item.id === id ? { ...item, covers: Object.keys(covers).length ? covers : undefined } : item);
  changed();
  return true;
}

/** Cambia una miniatura; con `undefined` vuelve a salir sola. Devuelve si la imagen entra. */
export function setCollectionFigure(id: string, game: number, change: FigureSetup | undefined): boolean {
  const target = collections.find(item => item.id === id);
  if (!target || (change?.art?.startsWith("data:") && change.art.length > COLLECTION_ART_MAX)) return false;
  const { [String(game)]: old, ...rest } = target.figures ?? {};
  const figures = change ? { ...rest, [String(game)]: { ...old, ...change } } : rest;
  collections = collections.map(item => item.id === id ? { ...item, figures: Object.keys(figures).length ? figures : undefined } : item);
  return changed();
}

/** Marca o desmarca la colección como página de inicio; una sola a la vez. */
export function setCollectionHome(id: string, on: boolean): void {
  collections = collections.map(item => ({ ...item, home: item.id === id ? on : false }));
  changed();
}

/**
 * Los juegos de una colección que de verdad se pueden mostrar: los que están en la lista dada (los instalados o
 * enlazados a la biblioteca, la misma que dibuja la página). Lo guardado de un juego que ya no está se oculta, no se borra.
 */
export function usableGames(available: readonly CatalogGame[], collection: Pick<Collection, "games" | "genre">): CatalogGame[] {
  return gamesOfCollection(available, collection as Collection);
}

/** Enciende o apaga que la colección muestre los juegos que el jugador no tiene. */
export function setCollectionMissing(id: string, on: boolean): void {
  collections = collections.map(item => (item.id === id ? { ...item, missing: on ? true : undefined } : item));
  changed();
}

export function renameCollection(id: string, name: string): void {
  collections = collections.map(item => (item.id === id ? { ...item, name: name.trim() } : item));
  changed();
}

export function deleteCollection(id: string): void {
  collections = collections.filter(item => item.id !== id);
  changed();
}

/** Pone o saca un juego de una colección. */
export function toggleCollectionGame(id: string, key: number): void {
  collections = collections.map(item => item.id === id
    ? { ...item, games: item.games.includes(key) ? item.games.filter(each => each !== key) : [...item.games, key] }
    : item);
  changed();
}

/** Pone la colección como estaba. */
export function restoreCollection(snapshot: Collection): void {
  collections = collections.map(item => (item.id === snapshot.id ? snapshot : item));
  changed();
}

export function setCollectionGames(id: string, games: readonly number[]): void {
  collections = collections.map(item => (item.id === id ? { ...item, games: [...games] } : item));
  changed();
}

export function setCollectionLayout(id: string, layout: CollectionLayout): void {
  collections = collections.map(item => (item.id === id ? { ...item, layout } : item));
  changed();
}

/** El género que la colección trae entero, o ninguno. */
export function setCollectionGenre(id: string, genre: string | undefined): void {
  collections = collections.map(item => (item.id === id ? { ...item, genre } : item));
  changed();
}

/** Pone o saca el panel vertical del costado. */
export function setCollectionGrid(id: string, grid: CollectionGrid): void {
  collections = collections.map(item => (item.id === id ? { ...item, grid } : item));
  changed();
}

export function setCollectionMosaic(id: string, mosaic: MosaicSettings): boolean {
  const pictures = [...framePictures(mosaic.banner), ...framePictures(mosaic.left), ...framePictures(mosaic.right), mosaic.grid.art];
  if (pictures.some(src => src?.startsWith("data:") && src.length > COLLECTION_ART_MAX)) return false;
  collections = collections.map(item => (item.id === id ? { ...item, mosaic } : item));
  return changed();
}

/** Cambia un marco del mosaico (el banner o una columna) sin tocar el resto. */
export function setMosaicFrame(id: string, part: "banner" | "left" | "right", frame: Frame): boolean {
  const current = collections.find(item => item.id === id);
  return current ? setCollectionMosaic(id, { ...mosaicOf(current), [part]: frame }) : false;
}

export function setCollectionPanel(id: string, panel: boolean): void {
  collections = collections.map(item => (item.id === id ? { ...item, panel } : item));
  changed();
}

/** El personaje del panel, de los que vienen con la aplicación. */
export function setCollectionCharacter(id: string, character: string): void {
  collections = collections.map(item => (item.id === id ? { ...item, character, art: undefined } : item));
  changed();
}

/**
 * La imagen del panel del costado. Se guarda adentro de la colección, en el navegador, así que **tiene tope**: una
 * foto de cámara pasa el millón de caracteres y lo que se rompe no es esta imagen sino todo el almacén. Devuelve si
 * entró, para poder decirlo en vez de perderla en silencio.
 */
export const COLLECTION_ART_MAX = 900_000;
export function setCollectionArt(id: string, art: string | undefined): boolean {
  if (art && art.length > COLLECTION_ART_MAX) return false;
  collections = collections.map(item => (item.id === id ? { ...item, art } : item));
  return changed();
}

/** La plantilla de las barras. Una imagen guardada como datos tiene el mismo tope que la del panel. */
export function setCollectionRace(id: string, race: RaceTemplate): boolean {
  const pictures = Object.values(race.games ?? {}).map(slot => slot.art);
  if (pictures.some(source => source?.startsWith("data:") && source.length > COLLECTION_ART_MAX)) return false;
  collections = collections.map(item => (item.id === id ? { ...item, race } : item));
  return changed();
}

export function setCollectionAdorn(id: string, slot: AdornSlot, adorn: Adorn): boolean {
  if (adorn.layers.some(layer => layer.src?.startsWith("data:") && layer.src.length > COLLECTION_ART_MAX)) return false;
  collections = collections.map(item => (item.id === id ? { ...item, adorn: { ...item.adorn, [slot]: adorn } } : item));
  return changed();
}

/**
 * Lo que guarda el editor de una plantilla, todo junto: nombre, franjas y banner. Los juegos puestos en las franjas
 * pasan a ser de la colección (los que ya tenía quedan). Devuelve si se pudo guardar.
 */
export function saveCollectionDesign(id: string, design: { name: string; race: RaceTemplate; banner: Adorn }): boolean {
  const pictures = [...Object.values(design.race.games ?? {}).map(slot => slot.art), ...design.banner.layers.map(layer => layer.src)];
  if (pictures.some(source => source?.startsWith("data:") && source.length > COLLECTION_ART_MAX)) return false;
  const placed = (design.race.stripes ?? []).filter((key): key is number => key !== null);
  collections = collections.map(item => item.id === id ? {
    ...item, name: design.name.trim() || item.name, race: design.race,
    adorn: { ...item.adorn, banner: design.banner }, games: [...new Set([...item.games, ...placed])],
  } : item);
  return changed();
}

/** Los juegos de una colección, en el orden en que están en la biblioteca. */
export function gamesOfCollection(games: readonly CatalogGame[], collection: Collection | undefined): CatalogGame[] {
  if (!collection) return [];
  const want = new Set(collection.games);
  const { genre } = collection;
  return games.filter(game => want.has(gameKey(game)) || (genre !== undefined && genreConceptIds(game.genres).includes(genre)));
}

/** Los juegos de una grilla en el orden que pidió el jugador: como los fue eligiendo, o por nombre. */
export function orderedForGrid(games: CatalogGame[], collection: Collection): CatalogGame[] {
  if (!layoutHasGrid(collection.layout)) return games;
  const { order } = collection.grid ?? DEFAULT_GRID;
  const name = (game: CatalogGame) => String(game.name ?? "");
  if (order === "az") return [...games].sort((a, b) => name(a).localeCompare(name(b)));
  if (order === "za") return [...games].sort((a, b) => name(b).localeCompare(name(a)));
  const rank = (game: CatalogGame) => { const at = collection.games.indexOf(gameKey(game)); return at < 0 ? collection.games.length : at; };
  return [...games].sort((a, b) => rank(a) - rank(b));
}

/**
 * Qué colección se está cambiando. El botón para cambiarla vive en la barra de la grilla y el asistente lo dibuja la
 * pantalla de la biblioteca, así que hace falta algo en el medio; es el mismo arreglo que el resto de la aplicación
 * usa para esto (`navigation/screenMenu.ts`, `gameArea.ts`).
 */
let editing: string | null = null;
const editors = new Set<() => void>();
const onEditor = (listener: () => void) => { editors.add(listener); return () => { editors.delete(listener); }; };
const getEditor = () => editing;
export const useCollectionEditor = () => useSyncExternalStore(onEditor, getEditor, getEditor);
export function openCollectionEditor(id: string | null): void {
  if (editing === id) return;
  editing = id;
  editors.forEach(listener => listener());
}

/** Qué parte de la colección se está ajustando: cada componente tiene su engranaje (CollectionGear.tsx). */
export type CollectionPart = "banner" | "stripes" | "view" | "games" | "general" | "panel" | "grid" | "mbanner" | "mleft" | "mright";
let studioPart: CollectionPart = "stripes";
export const getStudioPart = () => studioPart;
/** Qué colección tiene abierto el ajuste de un componente (CollectionSettings.tsx). */
let studio: string | null = null;
const studios = new Set<() => void>();
const onStudio = (listener: () => void) => { studios.add(listener); return () => { studios.delete(listener); }; };
const getStudio = () => studio;
export const useCollectionStudio = () => useSyncExternalStore(onStudio, getStudio, getStudio);
/** La parte abierta: pasar de un engranaje a otro con el panel abierto no cambia la colección, solo esto. */
export const useCollectionStudioPart = () => useSyncExternalStore(onStudio, getStudioPart, getStudioPart);
export function openCollectionStudio(id: string | null, part: CollectionPart = "stripes"): void {
  if (studio === id && studioPart === part) return;
  studio = id;
  studioPart = part;
  studios.forEach(listener => listener());
}

/** Solo para las pruebas: deja el almacén como recién abierto. */
export function resetCollections(): void {
  collections = [];
  openCollectionEditor(null);
  openCollectionStudio(null);
  changed();
}
