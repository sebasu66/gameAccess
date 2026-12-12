/**
 * Data for the catalog banner (CatalogSpotlight): the games that came out lately, the most played first (Seba,
 * 2026-12-06: the banner is for novelties, not for what Steam has on sale; Cyberpunk and Red Dead were there for their
 * discounts). Adult games stay out even with the parental policy off: the banner is the first thing anyone sees. It
 * looks at the last two weeks and widens the window (a month, two, three) until there are enough games with a usable
 * image. When the catalog changes, the banner is picked again. It is fetched once, early, so the banner is complete
 * (image decoded) before the catalog appears instead of popping in after the view has changed.
 *
 * New games often have no `library_hero` at the usual address (Steam now stores it under a hashed path), so each
 * game tries, in order: the catalog's hero image, the hero by app id, then the Steam details (hero, page background,
 * first screenshot). Images narrower than 1000 px are skipped (they would look blurry and badly cropped), and a game
 * with no usable image is left out of the banner.
 */
import { loadDetails } from "./api";
import { queryCatalogCache } from "./catalogCache";
import type { CatalogGame } from "./types";

export interface Slide { game: CatalogGame; url: string }

const MIN_WIDTH = 1000;
/** The artwork actually used by the banner stays available for this session. */
const held = new Map<string, HTMLImageElement>();

/** Keep the banner pictures alive across navigation; do not retain every candidate scanned. */
export function retainSpotlightImages(urls: readonly string[]): void {
  for (const url of urls) {
    if (held.has(url)) continue;
    const image = new Image();
    image.src = url;
    held.set(url, image);
    void image.decode().catch(() => { if (held.get(url) === image) held.delete(url); });
  }
}
let slides: Slide[] | null = null;
let loading: Promise<Slide[]> | null = null;
const listeners = new Set<() => void>();

/** How recent "lately" is, widened step by step; how many slides the banner needs; how many games are looked at per window. */
/** The last window is wide enough to take any game: the banner never stays short. `ENOUGH` leaves room for the ones the player already has, which the banner leaves out. */
export const RECENT_WINDOWS = [14, 30, 60, 90, 180, 365, 36500];
const ENOUGH = 15, CANDIDATES = 30;

const newGames = async (days: number) => (await queryCatalogCache({ released_only: true, hide_adult: true, max_age_days: days, sort_by: "popularity", limit: CANDIDATES })).items;

/** The recent games with an image, from the narrowest window that gives `enough` (never the same game twice). */
export async function widenUntilEnough(
  find: (days: number) => Promise<CatalogGame[]>,
  withArt: (games: CatalogGame[]) => Promise<Slide[]>,
  windows: readonly number[] = RECENT_WINDOWS,
  enough = ENOUGH,
): Promise<Slide[]> {
  let found: Slide[] = [];
  for (const days of windows) {
    if (found.length >= enough) break;
    const seen = new Set(found.map(slide => slide.game.id));
    found = [...found, ...await withArt((await find(days)).filter(game => !seen.has(game.id)))];
  }
  return found;
}

async function withImages(games: CatalogGame[]): Promise<Slide[]> {
  const found = await Promise.all(games.map(async game => ({ game, url: await imageFor(game) })));
  return found.filter((slide): slide is typeof slide & { url: string } => Boolean(slide.url));
}

async function usable(url: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    if (image.naturalWidth < MIN_WIDTH) return null;
    return image;
  } catch { return null; }
}

async function imageFor(game: CatalogGame): Promise<string | null> {
  const byId = game.app_id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/library_hero.jpg` : null;
  for (const candidate of [game.hero_image, byId]) {
    const found = await usable(candidate);
    if (found) return found.src;
  }
  try {
    const steam = (await loadDetails(game.id, game)).steam;
    for (const candidate of [steam?.hero_image, steam?.background, steam?.screenshots?.[0]?.full]) {
      const found = await usable(candidate);
      if (found) return found.src;
    }
  } catch { /* no details: the game is left out */ }
  return null;
}

/** The banner slides, fetched once. Safe to call many times. */
export function prefetchSpotlight(): Promise<Slide[]> {
  if (slides) return Promise.resolve(slides);
  loading ??= widenUntilEnough(newGames, withImages)
    .then(found => {
      slides = found;
      retainSpotlightImages(found.slice(0, 1).map(slide => slide.url));
      return slides;
    })
    .catch(() => { loading = null; return []; });
  return loading;
}

/** The catalog changed (new games from Steam): the banner is picked again, and the open one follows. */
export function onSpotlightChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
if (typeof window !== "undefined") window.addEventListener("gameaccess:catalog-data-changed", () => {
  slides = null;
  loading = null;
  void prefetchSpotlight().then(() => { for (const listener of listeners) listener(); });
});

/** The slides if they are already loaded (the banner then renders complete on its first frame). */
export const cachedSpotlight = (): Slide[] | null => slides;
