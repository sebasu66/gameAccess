import { PREFERENCES_CHANGED_EVENT } from "./aiProfile";
import { queryCatalogCache } from "./catalogCache";
import { getApiBaseUrl } from "./settings";
import { steamStatus } from "./steamLibrary";

const PREFERENCES_KEY = "gameaccess:preferences";
const NAMES_KEY = "gameaccess:taste-names";

export interface WishlistImport {
  /** Linked Steam accounts that were read. */
  accounts: number;
  /** Games put on the liked list now. */
  added: number;
  /** Wished games the player had already given a thumb: left as they were. */
  kept: number;
  /** Wished games that are not in Game Access's catalog, so they cannot be rated. */
  missing: number;
  /** Accounts whose wishlist came back empty: usually a private profile. */
  empty: number;
}

async function wishlistOf(api: string, steamId: string): Promise<number[]> {
  const response = await fetch(`${api.replace(/\/$/, "")}/steam/wishlist`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ steam_id: steamId }) });
  if (!response.ok) throw new Error(`wishlist_${response.status}`);
  const body = await response.json() as { app_ids: number[] };
  return body.app_ids;
}

/**
 * The games the player's linked Steam accounts are waiting for (their wishlists) go in as liked: wanting a game says
 * what they like. A game the player already rated keeps its thumb. Steam's "followed" games have no public API.
 */
export async function importSteamWishlist(): Promise<WishlistImport> {
  const status = await steamStatus();
  if (!status?.accounts.length) throw new Error("no_steam_accounts");
  const api = await getApiBaseUrl();
  const wished = new Set<number>();
  let empty = 0;
  for (const account of status.accounts) {
    const ids = await wishlistOf(api, account.steam_id64);
    if (!ids.length) empty += 1;
    ids.forEach(id => wished.add(id));
  }
  const ids = [...wished];
  const found = ids.length ? (await queryCatalogCache({ app_ids: ids, limit: ids.length })).items : [];
  const ratings = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "{}") as Record<number, 1 | -1>;
  const names = JSON.parse(localStorage.getItem(NAMES_KEY) || "{}") as Record<number, string>;
  let added = 0, kept = 0;
  for (const game of found) {
    if (ratings[game.id]) { kept += 1; continue; }
    ratings[game.id] = 1;
    names[game.id] = game.name;
    added += 1;
  }
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify(ratings));
  localStorage.setItem(NAMES_KEY, JSON.stringify(names));
  window.dispatchEvent(new Event(PREFERENCES_CHANGED_EVENT));
  return { accounts: status.accounts.length, added, kept, missing: ids.length - found.length, empty };
}
