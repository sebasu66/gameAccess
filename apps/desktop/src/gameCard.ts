/**
 * The player's own card for a game of the library (Seba, 2026-11-16): the name it shows, its cover, the genre that
 * represents it best and whether it is shown in Play. Steam's data stays as it is; this only corrects how the library
 * presents the game. Edited in the game's options (DigitalGameOptions › Card) and by the app's MCP tools
 * (mcp/libraryTools.ts). Keyed by Steam app id (the catalog id for a game without one), saved on this PC.
 */
import { deckGenres, genreConceptId, genreStoredName, rankedGenres } from "./libraryGenres";
import { useSyncExternalStore } from "react";
import type { CatalogGame } from "./types";

/**
 * **Una imagen por forma** (Seba, 2026-11-28): cada vista pide una distinta y estirar la misma se ve mal. La
 * vertical es la de la grilla y los mazos (600 × 900), la del hexágono es la de la colmena (casi cuadrada), la
 * horizontal (460 × 215) la de las listas y los juegos sin instalar, y el banner la apaisada ancha (1920 × 620) que
 * va de fondo en la ficha. Sin la suya, el hexágono usa la vertical; las demás siguen con la de Steam.
 */
export const ART_SLOTS = ["cover", "hex", "header", "banner"] as const;
export type ArtSlot = (typeof ART_SLOTS)[number];

/**
 * Cómo entra la imagen en la forma de su vista cuando la proporción no coincide. Sin nada, la llena y se recorta
 * por el centro; `start` y `end` eligen qué borde se conserva (izquierda/arriba, derecha/abajo); `whole` la muestra
 * entera, con aire a los costados.
 */
export const ART_FRAMES = ["start", "end", "whole"] as const;
export type ArtFrame = (typeof ART_FRAMES)[number];

export interface GameCard {
  /** Name shown in the library instead of the store's. */
  name?: string;
  /** Vertical: la portada de la grilla y de los mazos. Una dirección web o una imagen de esta PC. */
  cover?: string;
  /** La del hexágono de la colmena. */
  hex?: string;
  /** La horizontal de las listas (460 × 215). */
  header?: string;
  /** La apaisada ancha, de fondo. */
  banner?: string;
  /** El encuadre de las imágenes puestas por el jugador; solo las que no van centradas. */
  frame?: Partial<Record<ArtSlot, ArtFrame>>;
  /** The player's main genre (concept id, genreConcepts.json): it decides the game's deck instead of the automatic one. */
  genre?: string;
  /** The player's other genres for the game, the one that applies most first. Only with `genre`. */
  moreGenres?: string[];
  /** Not shown in Library › Play; the library manager still lists it so it can be shown again. */
  hidden?: boolean;
}

export const GAME_CARD_KEY = "gameaccess:game-card:v1";

type Cards = Readonly<Record<string, GameCard>>;

function clean(value: unknown): GameCard {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const text = (field: unknown) => typeof field === "string" && field.trim() ? field.trim() : undefined;
  const genre = text(raw.genre);
  const more = genre && Array.isArray(raw.moreGenres) ? [...new Set(raw.moreGenres.map(text).filter((id): id is string => Boolean(id) && id !== genre))] : [];
  const card: GameCard = { name: text(raw.name), cover: text(raw.cover), hex: text(raw.hex), header: text(raw.header), banner: text(raw.banner), genre, moreGenres: more.length ? more : undefined, hidden: raw.hidden === true || undefined };
  // El encuadre es de una imagen puesta: sin ella no queda nada que encuadrar.
  const frames = raw.frame && typeof raw.frame === "object" ? raw.frame as Record<string, unknown> : {};
  const framed = ART_SLOTS.filter(slot => card[slot] && (ART_FRAMES as readonly unknown[]).includes(frames[slot]));
  if (framed.length) card.frame = Object.fromEntries(framed.map(slot => [slot, frames[slot]])) as GameCard["frame"];
  return Object.fromEntries(Object.entries(card).filter(([, field]) => field !== undefined)) as GameCard;
}

function load(): Cards {
  try {
    const raw = JSON.parse(localStorage.getItem(GAME_CARD_KEY) || "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(raw).map(([key, card]) => [key, clean(card)]).filter(([, card]) => Object.keys(card).length));
  } catch { return {}; }
}

let cards: Cards = load();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const gameCardKey = (game: Pick<CatalogGame, "app_id" | "id">) => String(game.app_id ?? game.id);

export function getGameCard(game: Pick<CatalogGame, "app_id" | "id">): GameCard {
  return cards[gameCardKey(game)] ?? {};
}

/** Replaces the card of a game; an empty card removes it (the game goes back to Steam's data). */
export function setGameCard(game: Pick<CatalogGame, "app_id" | "id">, card: GameCard): GameCard {
  const key = gameCardKey(game);
  const next = clean(card);
  const { [key]: _old, ...rest } = cards;
  cards = Object.keys(next).length ? { ...rest, [key]: next } : rest;
  try { localStorage.setItem(GAME_CARD_KEY, JSON.stringify(cards)); } catch { /* kept for this session */ }
  listeners.forEach(listener => listener());
  return next;
}

/**
 * The card with one picture set (or removed, going back to Steam's). A different picture starts centered again;
 * `frame` is how it fills its place (null: centered).
 */
export function withArt(card: GameCard, slot: ArtSlot, source: string | undefined, frame?: ArtFrame | null): GameCard {
  const frames = { ...card.frame };
  const next = source?.trim() || undefined;
  if (frame) frames[slot] = frame;
  else if (frame === null || next !== card[slot]) delete frames[slot];
  return clean({ ...card, [slot]: next, frame: frames });
}

/** Every card, re-rendering when one changes. */
export const useGameCards = () => useSyncExternalStore(subscribe, () => cards, () => cards);

/** The player's genres for a game, the main one first; empty when the store's are used. */
export const cardGenres = (card: GameCard): string[] => card.genre ? [card.genre, ...card.moreGenres ?? []] : [];
/** The card with these genres, in order; none goes back to the store's. */
export const withCardGenres = (card: GameCard, genres: readonly string[]): GameCard =>
  clean({ ...card, genre: genres[0], moreGenres: genres.slice(1) });

type Shown = CatalogGame & { store_data?: Pick<CatalogGame, "genres" | "tag_sources"> };
/** The genres the store gives a game, the one that applies most first, also for one already shown with the player's. */
export const storeGenres = (game: Shown) => rankedGenres(game.store_data ?? game);

/**
 * The game as the library shows it: with the card's name and genres. The player's genres replace the store's for
 * everything that groups or filters (decks, double dial, hive, filters, collections by genre); labels that are not a
 * genre of the list (Indie, Early Access) stay. The cover is read where it is drawn.
 */
export function withGameCard<T extends CatalogGame>(game: T, all: Cards = cards): T {
  const card = all[gameCardKey(game)];
  if (!card?.name && !card?.genre) return game;
  const next: T & Shown = { ...game, name: card.name ?? game.name };
  if (card.genre) {
    const store = (game as Shown).store_data ?? { genres: game.genres, tag_sources: game.tag_sources };
    const own = cardGenres(card).map(genreStoredName);
    const listed = new Set(deckGenres());
    next.store_data = store;
    next.genres = [...own, ...(store.genres ?? []).filter(raw => !listed.has(genreConceptId(raw) ?? ""))];
    next.tag_sources = { ...store.tag_sources, "steam-store": [...own, ...store.tag_sources?.["steam-store"] ?? []] };
  }
  return next;
}

export const isHiddenGame = (game: Pick<CatalogGame, "app_id" | "id">, all: Cards = cards) => all[gameCardKey(game)]?.hidden === true;
