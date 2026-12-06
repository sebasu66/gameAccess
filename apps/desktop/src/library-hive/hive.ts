import { useSyncExternalStore } from "react";
import type { CatalogGame } from "../types";

/**
 * La colmena (vault/Colmena.md): una vista de la biblioteca donde **cada género** de los juegos del jugador es un hexágono,
 * puestos en espiral desde el centro (el género con más juegos va en medio) y sin límite de cantidad. Al tocar uno, los
 * hexágonos que lo rodean dejan de ser géneros y pasan a ser sus juegos, cada uno con su imagen (Seba, 2026-12-06).
 * Acá está el modelo —qué géneros hay y qué juegos entran—; el dibujo está en LibraryHive.tsx.
 */

/** Las seis direcciones entre hexágonos vecinos, en coordenadas axiales, en orden de giro. */
export const SLOTS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;
/** Cuántos juegos muestra un género como máximo: la colmena es una vista, no la grilla entera. */
export const MAX_PER_GENRE = 18;

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/**
 * Qué muestra cada juego en su hexágono (Seba, 2026-11-28): la carátula entera o **su logo**, el que publica Steam con
 * fondo transparente. El juego sin logo sigue con la carátula. Por defecto va el logo: la carátula no queda bien (Seba, 2026-12-06).
 */
export const HIVE_ART = ["cover", "logo"] as const;
export type HiveArt = (typeof HIVE_ART)[number];
const ART_STORE = "gameaccess:hive-art";

function readArt(): HiveArt {
  try { return localStorage.getItem(ART_STORE) === "cover" ? "cover" : "logo"; } catch { return "logo"; }
}

let art = readArt();
/** What one game shows, when the player chose it hexagon by hexagon (edit mode); the rest follow the setting of the whole view. Key: gameCardKey. */
const GAME_ART_STORE = "gameaccess:hive-art-game";
let gameArt: Readonly<Record<string, HiveArt>> = (() => { try { return JSON.parse(localStorage.getItem(GAME_ART_STORE) || "{}"); } catch { return {}; } })();
export const getHiveGameArt = () => gameArt;
export const useHiveGameArt = () => useSyncExternalStore(subscribe, getHiveGameArt, getHiveGameArt);
export function setHiveGameArt(key: string, next: HiveArt | null): void {
  const copy = { ...gameArt };
  if (next) copy[key] = next; else delete copy[key];
  gameArt = copy;
  try { localStorage.setItem(GAME_ART_STORE, JSON.stringify(copy)); } catch { /* se pierde al cerrar, no es grave */ }
  listeners.forEach(listener => listener());
}

/** The light behind the hexagons: a cyan glow (the default) or the dark green of the first design (Seba, 2026-12-06). */
export const HIVE_LIGHT = ["cyan", "green"] as const;
export type HiveLight = (typeof HIVE_LIGHT)[number];
const LIGHT_STORE = "gameaccess:hive-light";
let light: HiveLight = (() => { try { return localStorage.getItem(LIGHT_STORE) === "green" ? "green" : "cyan"; } catch { return "cyan"; } })();
export const getHiveLight = () => light;
export const useHiveLight = () => useSyncExternalStore(subscribe, getHiveLight, getHiveLight);
export function setHiveLight(next: HiveLight): void {
  light = next;
  try { localStorage.setItem(LIGHT_STORE, next); } catch { /* se pierde al cerrar, no es grave */ }
  listeners.forEach(listener => listener());
}

/** The sounds of the view (hiveSound.ts): on unless the player turned them off. */
const SOUND_STORE = "gameaccess:hive-sound";
let sound = (() => { try { return localStorage.getItem(SOUND_STORE) !== "off"; } catch { return true; } })();
export const getHiveSound = () => sound;
export const useHiveSound = () => useSyncExternalStore(subscribe, getHiveSound, getHiveSound);
export function setHiveSound(next: boolean): void {
  sound = next;
  try { localStorage.setItem(SOUND_STORE, next ? "on" : "off"); } catch { /* se pierde al cerrar, no es grave */ }
  listeners.forEach(listener => listener());
}

export const getHiveArt = () => art;
export const useHiveArt = () => useSyncExternalStore(subscribe, getHiveArt, getHiveArt);

export function setHiveArt(next: HiveArt): void {
  art = next;
  try { localStorage.setItem(ART_STORE, next); } catch { /* se pierde al cerrar, no es grave */ }
  listeners.forEach(listener => listener());
}

/** Todos los géneros de la biblioteca, del que más juegos tiene al que menos. */
export function genresBySize(games: readonly CatalogGame[]): string[] {
  const count = new Map<string, number>();
  for (const game of games) for (const genre of game.genres ?? []) count.set(genre, (count.get(genre) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es")).map(([genre]) => genre);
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
 * En qué hexágono se puede mostrar un juego: el de su género principal si está entre los géneros, y si no, el primero
 * que ese juego incluya. `null` quiere decir que el juego no tiene género.
 */
export function slotOfGame(game: CatalogGame, genres: readonly string[]): number | null {
  const own = game.genres ?? [];
  const main = own[0] ? genres.indexOf(own[0]) : -1;
  if (main >= 0) return main;
  const any = genres.findIndex(genre => Boolean(genre) && own.includes(genre));
  return any >= 0 ? any : null;
}
