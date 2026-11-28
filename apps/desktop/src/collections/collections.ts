import { useSyncExternalStore } from "react";
import type { CatalogGame } from "../types";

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
export const COLLECTION_LAYOUTS = ["mosaico", "carreras", "fila", "mazos", "estante"] as const;
export type CollectionLayout = (typeof COLLECTION_LAYOUTS)[number];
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
  /** El personaje del panel, de los que vienen con la aplicación (characters.ts). */
  character?: string;
  /** Una imagen propia para el panel, tal como la eligió el jugador (una dirección de datos); le gana al personaje. */
  art?: string;
}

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
        character: typeof item.character === "string" ? item.character : undefined,
        art: typeof item.art === "string" ? item.art : undefined,
      }));
  } catch { return []; }
}

export const getCollections = () => collections;
export const useCollections = () => useSyncExternalStore(subscribe, getCollections, getCollections);
export const findCollection = (id: string) => collections.find(item => item.id === id);

/** Una colección nueva. El identificador sale del nombre, y si ya está, se le suma un número. */
export function createCollection(name: string, games: readonly number[] = []): Collection {
  const base = name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "coleccion";
  let id = base;
  for (let n = 2; collections.some(item => item.id === id); n++) id = `${base}-${n}`;
  const made: Collection = { id, name: name.trim(), games: [...games], layout: "mosaico" };
  collections = [...collections, made];
  changed();
  return made;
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

export function setCollectionGames(id: string, games: readonly number[]): void {
  collections = collections.map(item => (item.id === id ? { ...item, games: [...games] } : item));
  changed();
}

export function setCollectionLayout(id: string, layout: CollectionLayout): void {
  collections = collections.map(item => (item.id === id ? { ...item, layout } : item));
  changed();
}

/** Pone o saca el panel vertical del costado. */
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

/** Los juegos de una colección, en el orden en que están en la biblioteca. */
export function gamesOfCollection(games: readonly CatalogGame[], collection: Collection | undefined): CatalogGame[] {
  if (!collection) return [];
  const want = new Set(collection.games);
  return games.filter(game => want.has(gameKey(game)));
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

/** Solo para las pruebas: deja el almacén como recién abierto. */
export function resetCollections(): void {
  collections = [];
  openCollectionEditor(null);
  changed();
}
