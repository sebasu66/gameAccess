import { useSyncExternalStore } from "react";
import type { CatalogGame } from "../types";

/**
 * La colmena (vault/Colmena.md): una vista de la biblioteca donde cada uno de los seis hexágonos alrededor del
 * centro es un género, y al abrirlo se extiende hacia afuera en juegos, cada uno con su imagen (Seba, 2026-11-22).
 * Acá está el modelo —qué género va en cada hexágono y qué juegos entran—; el dibujo está en LibraryHive.tsx.
 *
 * Sale del prototipo `examples/colmena`, pero sin la «flor»: ahí los seis hexágonos se abrían en un abanico de
 * paneles. Acá lo que se abre son juegos.
 */

/** Los seis lugares alrededor del centro, en coordenadas axiales de hexágono de punta arriba. */
export const SLOTS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;
export type Slot = 0 | 1 | 2 | 3 | 4 | 5;
/** Cuántos juegos muestra un género como máximo: la colmena es una vista, no la grilla entera. */
export const MAX_PER_GENRE = 10;

const STORE = "gameaccess:colmena-generos";

/**
 * El género de cada hexágono. La personalización es simple a propósito (Seba, 2026-11-22): se elige el género de
 * cada uno y nada más. Vacío quiere decir «el que corresponda por tamaño», que es lo que calcula `defaultGenres`.
 */
let chosen: readonly string[] = read();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

function read(): readonly string[] {
  try {
    const raw = localStorage.getItem(STORE);
    const list = raw ? JSON.parse(raw) : null;
    if (Array.isArray(list) && list.every(item => typeof item === "string")) return list.slice(0, SLOTS.length);
  } catch { /* sin memoria del navegador la colmena arranca con los géneros que más juegos tengan */ }
  return [];
}

/**
 * Qué muestra cada juego en su hexágono (Seba, 2026-11-28): la carátula entera o **su logo**, el que publica Steam con
 * fondo transparente. El juego sin logo sigue con la carátula.
 */
export const HIVE_ART = ["cover", "logo"] as const;
export type HiveArt = (typeof HIVE_ART)[number];
const ART_STORE = "gameaccess:hive-art";

function readArt(): HiveArt {
  try { return localStorage.getItem(ART_STORE) === "logo" ? "logo" : "cover"; } catch { return "cover"; }
}

let art = readArt();
export const getHiveArt = () => art;
export const useHiveArt = () => useSyncExternalStore(subscribe, getHiveArt, getHiveArt);

export function setHiveArt(next: HiveArt): void {
  art = next;
  try { localStorage.setItem(ART_STORE, next); } catch { /* se pierde al cerrar, no es grave */ }
  listeners.forEach(listener => listener());
}

export const getHiveGenres = () => chosen;
export const useHiveGenres = () => useSyncExternalStore(subscribe, getHiveGenres, getHiveGenres);

export function setHiveGenre(slot: Slot, genre: string): void {
  const next = [...chosen];
  while (next.length < SLOTS.length) next.push("");
  next[slot] = genre;
  chosen = next;
  try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* se pierde al cerrar, no es grave */ }
  listeners.forEach(listener => listener());
}

/** Todos los géneros de la biblioteca, del que más juegos tiene al que menos. */
export function genresBySize(games: readonly CatalogGame[]): string[] {
  const count = new Map<string, number>();
  for (const game of games) for (const genre of game.genres ?? []) count.set(genre, (count.get(genre) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es")).map(([genre]) => genre);
}

/** Los seis géneros que se muestran: los elegidos, y donde no hay elección, los que más juegos tengan. */
export function hiveGenres(games: readonly CatalogGame[], picked: readonly string[] = chosen): string[] {
  const ranked = genresBySize(games);
  const taken = new Set(picked.filter(Boolean));
  const rest = ranked.filter(genre => !taken.has(genre));
  let next = 0;
  return SLOTS.map((_, slot) => picked[slot] || rest[next++] || ranked[slot] || "");
}

/**
 * Los juegos de un género, como mucho `MAX_PER_GENRE`. Primero los que son de ese género **en primer lugar** (es su
 * género principal, el primero que trae la ficha), y después el resto de los que lo incluyen; dentro de cada montón,
 * los jugados hace menos tiempo primero, que es el criterio que pidió Seba para cuando hay más de diez.
 */
export function gamesOfGenre(games: readonly CatalogGame[], genre: string, history: Record<number, number> = {}, max = MAX_PER_GENRE, pin?: number): CatalogGame[] {
  if (!genre) return [];
  const played = (game: CatalogGame) => history[game.app_id ?? 0] || 0;
  const rank = (game: CatalogGame) => ((game.genres ?? [])[0] === genre ? 0 : 1);
  const ordered = games
    .filter(game => (game.genres ?? []).includes(genre))
    .sort((a, b) => rank(a) - rank(b) || played(b) - played(a) || a.name.localeCompare(b.name, "es"));
  // El juego al que se fue desde el buscador entra siempre, y entra primero: si no, el que quedaba afuera por ser
  // el once no aparecía en ningún lado y la búsqueda no servía para encontrarlo (Seba, 2026-11-27).
  const pinned = pin === undefined ? undefined : ordered.find(game => game.id === pin);
  return (pinned ? [pinned, ...ordered.filter(game => game.id !== pin)] : ordered).slice(0, max);
}

/** Cómo se comparan los nombres: sin acentos y sin mayúsculas, que es como se escribe al buscar apurado. */
const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Lo que encontró el buscador de la colmena. **No filtra el panal**: los seis géneros son los de toda la biblioteca
 * y siguen en su lugar; esto es una lista de a dónde ir (Seba, 2026-11-27). Primero los que empiezan con lo escrito.
 */
export function hiveMatches(games: readonly CatalogGame[], query: string, max = 8): CatalogGame[] {
  const needle = plain(query.trim());
  if (needle.length < 2) return [];
  const found = games.filter(game => plain(game.name).includes(needle));
  const starts = (game: CatalogGame) => (plain(game.name).startsWith(needle) ? 0 : 1);
  return found.sort((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name, "es")).slice(0, max);
}

/**
 * En qué hexágono se puede mostrar un juego: el de su género principal si está puesto, y si no, el primero de los
 * seis que ese juego incluya. `null` quiere decir que con estos seis géneros no hay dónde mostrarlo.
 */
export function slotOfGame(game: CatalogGame, genres: readonly string[]): Slot | null {
  const own = game.genres ?? [];
  const main = own[0] ? genres.indexOf(own[0]) : -1;
  if (main >= 0) return main as Slot;
  const any = genres.findIndex(genre => Boolean(genre) && own.includes(genre));
  return any >= 0 ? (any as Slot) : null;
}
