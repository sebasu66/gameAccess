import { queryCatalogCache } from "./catalogCache";
import { genreConceptIds, genreIsSoftware } from "./libraryGenres";
import { gameTraits, type Ratings } from "./tasteProfile";

/**
 * The hours played of the games of the registered Steam accounts (Seba, 2026-12-07). Every Steam sync brings, for each game,
 * the minutes played added up over all the linked accounts and when it was last played; they are kept here, whole each time.
 * A game played for hours that the player never rated is a taste signal too: see `playedAsLikes`.
 */
export const PLAYTIME_KEY = "gameaccess:steam-playtime";
const PLAYED_TRAITS_KEY = "gameaccess:steam-played-traits";

export interface Played { minutes: number; last_played: number }
/** The traits of a played game, with the id it has in the catalog (the ratings are keyed by that one, not by the AppID). */
interface PlayedTraits { id: number; name: string; traits: string[] }

/** Below this many minutes a game was only tried: it says nothing about the taste. */
const MIN_MINUTES = 5 * 60;
/** Hours at which a played game weighs as much as a thumb up. */
const FULL_WEIGHT_HOURS = 30;
/** Only the most played games get their traits kept: the storage stays small however big the library is. */
const KEPT_GAMES = 300;

function read<T>(key: string, empty: T): T {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? empty; } catch { return empty; }
}

/** Minutes played by AppID. */
export function loadPlaytime(): Record<number, Played> {
  return read<Record<number, Played>>(PLAYTIME_KEY, {});
}

/** Keeps what the last sync brought; an answer without hours (an older server) leaves what was kept. */
export function saveSteamPlaytime(raw: Record<string, Played> | undefined): boolean {
  if (!raw || typeof raw !== "object") return false;
  try { localStorage.setItem(PLAYTIME_KEY, JSON.stringify(raw)); return true; } catch { return false; /* storage full: the next sync tries again */ }
}

const hoursOf = (played?: Played) => (played?.minutes ?? 0) / 60;

/** The most played games (AppID, hours), most first. */
export function mostPlayed(limit = 10): Array<{ app_id: number; hours: number; last_played: number }> {
  return Object.entries(loadPlaytime())
    .map(([app_id, played]) => ({ app_id: Number(app_id), hours: hoursOf(played), last_played: played.last_played ?? 0 }))
    .filter(item => item.hours > 0).sort((a, b) => b.hours - a.hours).slice(0, limit);
}

/**
 * Keeps the traits (genres, tags...) of the most played games that are not saved yet, asking the catalog once for them:
 * the taste is computed from traits and a played game has none until it is looked up. Software (Blender...) is left out.
 */
export async function rememberPlayedTraits(): Promise<void> {
  const played = mostPlayed(KEPT_GAMES).filter(item => item.hours * 60 >= MIN_MINUTES);
  const saved = read<Record<number, PlayedTraits>>(PLAYED_TRAITS_KEY, {});
  const missing = played.map(item => item.app_id).filter(id => !saved[id]);
  if (!missing.length) return;
  const found = await queryCatalogCache({ app_ids: missing, limit: missing.length });
  for (const game of found.items) {
    const appId = game.app_id ?? game.id;
    if (genreConceptIds(game.genres).some(genreIsSoftware)) { saved[appId] = { id: game.id, name: game.name, traits: [] }; continue; }
    saved[appId] = { id: game.id, name: game.name, traits: gameTraits(game) };
  }
  const keep = new Set(played.map(item => item.app_id));
  for (const id of Object.keys(saved).map(Number)) if (!keep.has(id)) delete saved[id];
  try { localStorage.setItem(PLAYED_TRAITS_KEY, JSON.stringify(saved)); } catch { /* the played games then do not count until the next sync */ }
}

/**
 * The played games the player never rated, as liked games with a weight (the hours up to FULL_WEIGHT_HOURS, then one thumb up).
 * A thumb up or down always wins over the hours: the player said it in so many words.
 */
export function playedAsLikes(ratings: Ratings): Array<{ name: string; traits: string[]; weight: number }> {
  const playtime = loadPlaytime();
  const saved = read<Record<number, PlayedTraits>>(PLAYED_TRAITS_KEY, {});
  const likes: Array<{ name: string; traits: string[]; weight: number }> = [];
  for (const [appId, entry] of Object.entries(saved)) {
    const hours = hoursOf(playtime[Number(appId)]);
    if (!entry.traits.length || hours * 60 < MIN_MINUTES || ratings[entry.id] != null) continue;
    likes.push({ name: entry.name, traits: entry.traits, weight: Math.min(1, hours / FULL_WEIGHT_HOURS) });
  }
  return likes;
}
