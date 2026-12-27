import { queryCatalogCache } from "./catalogCache";
import { genreConceptIds, genreIsSoftware } from "./libraryGenres";
import { libraryScanState } from "./libraryScan";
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
/** Hours played say more than a thumb, which may be given to an idea that was never played: every this many hours weigh as
 * much as one thumb up (40 hours are two), up to MAX_HOURS_WEIGHT so one huge game does not become the whole profile. */
const THUMB_HOURS = 20;
const MAX_HOURS_WEIGHT = 5;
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

/** Game Access counts how many times a game was started, not for how long: what each number of plays is worth in hours
 * (1 play is an hour, 5 are ten, 15 or more are forty; in between, in proportion). */
const PLAYS_AS_HOURS = [[0, 0], [1, 1], [5, 10], [15, 40]] as const;
export function playsAsHours(plays: number): number {
  const next = PLAYS_AS_HOURS.findIndex(([count]) => count >= plays);
  if (next < 0) return PLAYS_AS_HOURS[PLAYS_AS_HOURS.length - 1][1];
  if (next === 0) return 0;
  const [fromPlays, fromHours] = PLAYS_AS_HOURS[next - 1], [toPlays, toHours] = PLAYS_AS_HOURS[next];
  return fromHours + (plays - fromPlays) / (toPlays - fromPlays) * (toHours - fromHours);
}

/** Hours of each game by AppID: the ones Steam measured or what its Game Access plays are worth, whichever is more (they
 * may be the same sessions, so they are not added). */
function hoursByApp(): Map<number, number> {
  const hours = new Map(Object.entries(loadPlaytime()).map(([app, played]) => [Number(app), hoursOf(played)]));
  for (const game of libraryScanState().games) {
    if (game.app_id && (game.plays ?? 0) > 0) hours.set(game.app_id, Math.max(hours.get(game.app_id) ?? 0, playsAsHours(game.plays ?? 0)));
  }
  return hours;
}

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
  const played = [...hoursByApp()].map(([app_id, hours]) => ({ app_id, hours }))
    .filter(item => item.hours * 60 >= MIN_MINUTES).sort((a, b) => b.hours - a.hours).slice(0, KEPT_GAMES);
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

/** Hours played of one game, by its AppID or, when only the catalog id is known, through the kept traits. */
export function hoursPlayed(gameId: number, appId?: number | null): number {
  const played = appId ?? Object.entries(read<Record<number, PlayedTraits>>(PLAYED_TRAITS_KEY, {})).find(([, entry]) => entry.id === gameId)?.[0];
  return played == null ? 0 : hoursByApp().get(Number(played)) ?? 0;
}

/**
 * What the hours add to the liked side: each game played enough, with a weight by its hours (THUMB_HOURS make one thumb up).
 * A game with a thumb up gets it on top of its thumb; a thumb down wins over any number of hours.
 */
export function playedAsLikes(ratings: Ratings): Array<{ name: string; traits: string[]; weight: number }> {
  const byApp = hoursByApp();
  const saved = read<Record<number, PlayedTraits>>(PLAYED_TRAITS_KEY, {});
  const likes: Array<{ name: string; traits: string[]; weight: number }> = [];
  for (const [appId, entry] of Object.entries(saved)) {
    const hours = byApp.get(Number(appId)) ?? 0;
    if (!entry.traits.length || hours * 60 < MIN_MINUTES || ratings[entry.id] === -1) continue;
    likes.push({ name: entry.name, traits: entry.traits, weight: Math.min(MAX_HOURS_WEIGHT, hours / THUMB_HOURS) });
  }
  return likes;
}
