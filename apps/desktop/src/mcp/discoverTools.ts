/**
 * Discover: the catalog and the player's taste, for "suggest me new games" and "something co-op like X". The search
 * builds its query exactly as the catalog screen does (catalogParamsFromFilters) and the parental policy applies to it
 * the same way, so an AI never finds what the controls hide.
 */
import { loadAiProfile, describeProfile } from "../aiProfile";
import { catalogParamsFromFilters, loadCatalogGenreNames } from "../catalogFilterParams";
import { queryCatalogCache, type CatalogQueryParams } from "../catalogCache";
import { defaultLibraryFilters, LIBRARY_FEATURE_OPTIONS, type LibraryFeatureKey, type LibrarySearchFilters } from "../librarySearch";
import { applyParentalPolicy } from "../parentalControl";
import { libraryScanState, scanLibrary } from "../libraryScan";
import { loadTasteNames } from "../tasteProfile";
import { gameSignals, readRatings } from "./magazineTools";
import { mostPlayed, hoursPlayed } from "../steamPlaytime";
import type { CatalogGame } from "../types";
import { getPluginSources } from "../catalog/PluginSources";
import { parseDownloadSize } from "../downloadSize";
import { genreConceptId, primaryGenre } from "../libraryGenres";
import { steamFreeKind } from "../freeSteamGames";
import { setAppScreen } from "../appScreen";
import { addMcpSuggestions, attachMcpReportVideo, gameKey, removeMcpSuggestions, savedSuggestionIds, savedSuggestions, showMcpSuggestions, type McpMatch, type McpReport } from "../mcpSuggestions";
import { getAppLocale } from "../i18n";
import { askPlayer } from "./confirm";
import { selectNavigationSection } from "../navigation/navigationSelection";
import { bool, gb, list, num, str, ToolError, type McpTool } from "./tools";

const SORTS = { popularity: "steam-popularity", rating: "steam-review-score", newest: "release-date", name: "name" } as const;
type SortName = keyof typeof SORTS;

/** A game as the AI needs it: enough to choose and to tell the player why, without the whole record. */
export function gameSummary(game: CatalogGame) {
  return {
    app_id: game.app_id,
    name: game.name,
    release_date: game.release_date ?? null,
    genres: game.genres ?? [],
    tags: (game.tags ?? []).slice(0, 8),
    review_score: game.steam_review_score ?? null,
    review_count: game.steam_review_count ?? null,
    downloadable: Boolean(game.has_downloads ?? (game.availableSourceCount ?? game.source_count ?? 0) > 0),
    // Free on Steam (free_to_play, demo, free_to_keep: a giveaway; free_weekend: played, not kept): Steam installs it.
    steam_free: steamFreeKind(game),
    installs_with: steamFreeKind(game) && steamFreeKind(game) !== "free_weekend" ? "steam" : "sources",
    short_description: game.short_description ?? null,
  };
}

/** The catalog record of one game, by its Steam app id, or a refusal the AI can act on. */
export async function catalogGame(appId: number): Promise<CatalogGame> {
  const found = await queryCatalogCache({ app_ids: [appId], limit: 1 });
  const game = found.items[0];
  if (!game) throw new ToolError(`No game with app_id ${appId} in the catalog. Use catalog_search to find its app_id.`);
  return game;
}

/** How many games ask the sources for their size at once. */
const SIZE_LANES = 8;

/** The smallest download the sources offer for each game, in bytes; a game without sources or sizes is left out. */
export async function downloadSizes(games: readonly CatalogGame[]): Promise<Map<number, number>> {
  const found = new Map<number, number>();
  const queue = games.filter(game => game.has_downloads ?? (game.availableSourceCount ?? game.source_count ?? 0) > 0);
  await Promise.all(Array.from({ length: SIZE_LANES }, async () => {
    for (let game = queue.shift(); game; game = queue.shift()) {
      const sizes = (await getPluginSources(game).catch(() => [])).map(source => parseDownloadSize(source.size)).filter((size): size is number => size != null);
      if (sizes.length) found.set(gameKey(game), Math.min(...sizes));
    }
  }));
  return found;
}

const featureKeys = () => LIBRARY_FEATURE_OPTIONS.map(option => option.key);

/**
 * What an AI must never suggest (Seba, 2026-12-04): the games the player already has (installed, in the library or in
 * a linked Steam account's library) and those they marked as disliked. Done here, not left to the AI's care.
 */
async function alreadyKnown(): Promise<(game: CatalogGame) => "in_library" | "disliked" | null> {
  if (!libraryScanState().summary) await scanLibrary();
  const owned = new Set(libraryScanState().games.map(entry => entry.app_id));
  const disliked = new Set(Object.entries(readRatings()).filter(([, rating]) => rating === -1).map(([id]) => Number(id)));
  return game => owned.has(gameKey(game)) ? "in_library" : disliked.has(game.id) || disliked.has(gameKey(game)) ? "disliked" : null;
}

const STEAM_IMAGE = /^https:\/\/([a-z0-9-]+\.)*steamstatic\.com\//i;
const WEB_LINK = /^https:\/\/[^\s]+$/i;

/** The report an AI sent for one game, cleaned: lengths cut, only https links, only Steam pictures (the app loads no others). */
function matchesOf(item: Record<string, unknown>): McpMatch[] {
  return (Array.isArray(item.matches) ? item.matches as Array<Record<string, unknown>> : []).flatMap(entry => {
    const label = str(entry, "criterion"); const fit = str(entry, "fit");
    return label && (fit === "yes" || fit === "partly" || fit === "no") ? [{ label: label.slice(0, 40), fit: fit as McpMatch["fit"] }] : [];
  }).slice(0, 5);
}

const MATCHES_SCHEMA = (description: string) => ({ type: "array", maxItems: 5, description, items: { type: "object", properties: { criterion: { type: "string", description: "Two or three words: arcade, cars, family, local multiplayer..." }, fit: { type: "string", enum: ["yes", "partly", "no"] } }, required: ["criterion", "fit"], additionalProperties: false } });

/** The two languages of the app: a version in another one would never be shown. */
const LANGUAGES = ["es", "en"] as const;
const LANGUAGE_SCHEMA = { type: "string", enum: [...LANGUAGES], description: "The language of every text in this call. To offer the same games in both, call once per language: the player reads the one of their app (player_taste.app_language)." };
function languageOf(args: Record<string, unknown>): string | undefined {
  const value = str(args, "language")?.toLowerCase();
  if (value && !(LANGUAGES as readonly string[]).includes(value)) throw new ToolError(`"language" must be one of: ${LANGUAGES.join(", ")}.`);
  return value;
}
/** The AppIDs among `ids` the catalog has as already out (early access counts). */
async function releasedIds(ids: number[]): Promise<Set<number | null | undefined>> {
  if (!ids.length) return new Set();
  const out = await queryCatalogCache({ app_ids: ids, limit: ids.length, released_only: true });
  return new Set(out.items.map(game => game.app_id));
}

const SECTION = (description: string) => ({ type: "string", description: `${description} Paragraphs separated by a blank line.` });
/** The presentation the player sees is fixed (ReportSlides.tsx): six slides, always the same, each with one screenshot. */
const ARTICLE_SCHEMA = {
  type: "object", description: "The report is a fixed presentation of six slides, the same template and look for every game; you only fill it. 1 cover: headline, tagline, hook (over the screenshot: its age rating and how it is played; the game's logo stays on every slide). 2 why you: fit and your_games (the player's games it is like, as a table over the screenshot). 3 how it plays: gameplay (its genres, drawn by Game Access). 4 if you come from: comparisons, the closest relative first. 5 what is said: reception, scores and voices (the Steam score is drawn by Game Access). 6 verdict: verdict only, with Like / Dislike (the genre radar against the player, drawn by Game Access). Write as a games critic who researched the game for this player, speaking to them personally, naming their games and hours (player_taste). Each slide shows its text in a small glass panel over a big screenshot and holds about 110 words: keep every field within its length, the panel does not grow. No markdown.",
  properties: {
    headline: { type: "string", description: "Slide 1 title: a short line with character, under 7 words." },
    tagline: { type: "string", description: "Slide 1: one line under the title, under 14 words (\"The board game you were waiting for without knowing it\")." },
    hook: SECTION("Slide 1: why this game caught your eye for this player, naming two or three of their games with their hours, and what they would miss judging by its look. 50 to 80 words."),
    fit: SECTION("Slide 2, why you: what of their profile this game meets at once (genres, mechanics, what they declared), and the one match that matters most. 50 to 80 words."),
    your_games: { type: "array", minItems: 3, maxItems: 6, description: "Slide 2: the player's games this one is like, the closest first. Only say which games and why: Game Access draws each one with its icon, its name, the player's hours and their like.", items: { type: "object", properties: {
      app_id: { type: "integer", description: "The game's app_id from player_taste (most_played, steam_history, liked_games)." },
      shares: { type: "string", description: "What it shares with this game, under 7 words." } }, required: ["app_id", "shares"], additionalProperties: false } },
    gameplay: SECTION("Slide 3, how it plays: one concrete situation in play, step by step, that shows its depth (positioning, combos, synergies). 70 to 100 words."),
    comparisons: { type: "array", minItems: 1, maxItems: 3, description: "Slide 4, if you come from: against the player's games. The closest relative first; together under 110 words.", items: { type: "object", properties: { game: { type: "string", description: "The name of a game the player played (player_taste)." }, text: SECTION("What carries over, what is different, what they will love or miss. 30 to 50 words.") }, required: ["game", "text"], additionalProperties: false } },
    reception: SECTION("Slide 5, what is said: critics against players, and the one criticism that matters most for this player. 40 to 55 words: the scores need the room below it."),
    scores: { type: "array", maxItems: 3, description: "Slide 5: up to three critics' scores you verified (Metacritic, outlets). Do not include the Steam score: Game Access draws it.", items: { type: "object", properties: { source: { type: "string", description: "The outlet or site, under 4 words." }, score: { type: "string", description: "As published: 80/100, 8/10, 71." } }, required: ["source", "score"], additionalProperties: false } },
    voices: { type: "array", minItems: 3, maxItems: 4, description: "Real phrases from reviews, critics or Steam players, translated to the player's language; one floats over the screenshot of each slide, in this order: what is said, if you come from, how it plays, cover. At least one against.", items: { type: "object", properties: {
      text: { type: "string", description: "The phrase, under 18 words." }, by: { type: "string", description: "Who said it, under 6 words: an outlet, or \"Player, 70 h\"." }, tone: { type: "string", enum: ["good", "bad"] } }, required: ["text", "tone"], additionalProperties: false } },
    verdict: SECTION("Slide 6, your verdict: why this game, for this player, now; your main doubt; a clear recommendation. 40 to 70 words."),
    age: { type: "string", description: "The age rating you verified, as published: PEGI 12, ESRB T, USK 16. Leave out if unknown." },
  },
  required: ["headline", "tagline", "hook", "fit", "your_games", "gameplay", "comparisons", "reception", "voices", "verdict"], additionalProperties: false,
};

function reportOf(item: Record<string, unknown>): McpReport {
  const article = (item.article && typeof item.article === "object" ? item.article : {}) as Record<string, unknown>;
  const text = (key: string, max: number) => (str(item, key) ?? "").trim().slice(0, max) || undefined;
  const objects = (key: string) => (Array.isArray(item[key]) ? item[key] as Array<Record<string, unknown>> : []).filter(entry => entry && typeof entry === "object");
  const videos = objects("videos").flatMap(entry => { const title = str(entry, "title"); const url = str(entry, "url")?.trim(); return title && url && WEB_LINK.test(url) ? [{ title: title.slice(0, 120), url }] : []; }).slice(0, 4);
  const links = objects("links").flatMap(entry => { const label = str(entry, "label"); const url = str(entry, "url")?.trim(); return label && url && WEB_LINK.test(url) ? [{ label: label.slice(0, 40), url }] : []; }).slice(0, 5);
  const section = (key: string) => (str(article, key) ?? "").trim().slice(0, 5000) || undefined;
  const lines = (key: string, max: number, length: number) => list(article, key).map(line => line.slice(0, length)).slice(0, max);
  const comparisons = (Array.isArray(article.comparisons) ? article.comparisons as Array<Record<string, unknown>> : []).flatMap(entry => {
    const game = str(entry, "game"); const why = str(entry, "text");
    return game && why ? [{ game: game.slice(0, 80), text: why.slice(0, 3000) }] : [];
  }).slice(0, 4);
  const yourGames = (Array.isArray(article.your_games) ? article.your_games as Array<Record<string, unknown>> : []).flatMap(entry => {
    const shares = str(entry, "shares"); const appId = Number(entry.app_id);
    return shares && Number.isFinite(appId) && appId > 0 ? [{ appId: Math.round(appId), shares: shares.slice(0, 80) }] : [];
  }).slice(0, 6);
  const voices = (Array.isArray(article.voices) ? article.voices as Array<Record<string, unknown>> : []).flatMap(entry => {
    const phrase = str(entry, "text"); const tone = str(entry, "tone");
    return phrase && (tone === "good" || tone === "bad") ? [{ text: phrase.slice(0, 160), by: str(entry, "by")?.slice(0, 50), tone: tone as "good" | "bad" }] : [];
  }).slice(0, 4);
  const scores = (Array.isArray(article.scores) ? article.scores as Array<Record<string, unknown>> : []).flatMap(entry => {
    const source = str(entry, "source"); const score = str(entry, "score") ?? (typeof entry.score === "number" ? String(entry.score) : undefined);
    return source && score ? [{ source: source.slice(0, 30), score: score.slice(0, 10) }] : [];
  }).slice(0, 3);
  return {
    article: {
      headline: section("headline")?.slice(0, 120), tagline: section("tagline")?.slice(0, 160), hook: section("hook"), fit: section("fit"), yourGames,
      game: section("game"), world: section("world"), gameplay: section("gameplay"),
      comparisons, reception: section("reception"), scores, voices, verdict: section("verdict"),
      age: section("age")?.slice(0, 16),
      quotes: lines("quotes", 2, 200), captions: lines("captions", 8, 160),
    },
    good: text("good", 4000), bad: text("bad", 4000),
    screenshots: list(item, "screenshots").filter(url => STEAM_IMAGE.test(url)).slice(0, 8),
    videos: videos.length ? videos : undefined, links: links.length ? links : undefined,
  };
}

async function search(args: Record<string, unknown>) {
  const sort = (str(args, "sort") ?? "popularity") as SortName;
  if (!(sort in SORTS)) throw new ToolError(`"sort" must be one of: ${Object.keys(SORTS).join(", ")}`);
  const features = list(args, "features");
  const unknown = features.filter(key => !featureKeys().includes(key as LibraryFeatureKey));
  if (unknown.length) throw new ToolError(`Unknown features: ${unknown.join(", ")}. Use catalog_filters for the list.`);
  const filters: LibrarySearchFilters = applyParentalPolicy({
    ...defaultLibraryFilters(),
    genres: list(args, "genres"),
    excludeGenres: list(args, "exclude_genres"),
    features: features as LibraryFeatureKey[],
    excludeFeatures: list(args, "exclude_features") as LibraryFeatureKey[],
    minReviewScore: num(args, "min_review_score", { min: 0, max: 100 }),
  });
  const names = await loadCatalogGenreNames();
  const limit = num(args, "limit", { min: 1, max: 100 }) ?? 40;
  const params: CatalogQueryParams = {
    // Steam tags (survival, roguelike, farming...) are matched as words of the query, all of them: unlike genres, which match any.
    ...catalogParamsFromFilters([str(args, "query") ?? "", ...list(args, "tags")].join(" ").trim(), filters, names),
    sort_by: SORTS[sort],
    sort_direction: sort === "name" ? "asc" : "desc",
    limit,
    offset: num(args, "offset", { min: 0 }) ?? 0,
  };
  if (bool(args, "released_only")) params.released_only = true;
  const yearFrom = num(args, "release_year_from"); if (yearFrom) params.release_year_from = yearFrom;
  const yearTo = num(args, "release_year_to"); if (yearTo) params.release_year_to = yearTo;
  if (bool(args, "downloadable_only")) params.has_downloads = true;
  const owned = new Set(libraryScanState().games.filter(game => game.installed).map(game => game.app_id));
  const fresh = bool(args, "not_installed") ?? false;
  const known = fresh ? await alreadyKnown() : () => null;
  const wantedGenre = str(args, "main_genre");
  const mainGenre = wantedGenre ? genreConceptId(wantedGenre) : null;
  if (wantedGenre && !mainGenre) throw new ToolError(`"${wantedGenre}" is not a genre. Use catalog_filters for the list.`);
  if (mainGenre && !params.genres?.length) params.genres = catalogParamsFromFilters("", { ...defaultLibraryFilters(), genres: [mainGenre] }, names).genres;
  const maxGb = num(args, "max_download_gb", { min: 0 });
  // These filters are applied here, over what the query answers (as are the games the player has or disliked): ask for more to still fill the page.
  const narrowed = maxGb != null || mainGenre != null;
  const result = await queryCatalogCache(narrowed ? { ...params, limit: 200 } : fresh ? { ...params, limit: Math.min(200, limit + libraryScanState().games.length + 50) } : params);
  let games = result.items.filter(game => !known(game) && (!mainGenre || primaryGenre(game) === mainGenre));
  const sizes = maxGb != null || bool(args, "with_sizes") ? await downloadSizes(maxGb != null ? games : games.slice(0, limit)) : null;
  let unknownSize = 0;
  if (maxGb != null && sizes) {
    unknownSize = games.filter(game => !sizes.has(gameKey(game))).length;
    games = games.filter(game => (sizes.get(gameKey(game)) ?? Infinity) <= maxGb * 1e9);
  }
  games = games.slice(0, limit);
  const show = bool(args, "show") ?? false;
  // What goes on the player's screen is only what is already out.
  if (show && !params.released_only && games.length) {
    const out = await releasedIds(games.flatMap(game => game.app_id ? [game.app_id] : []));
    games = games.filter(game => !game.app_id || out.has(game.app_id));
  }
  if (show && games.length) {
    showMcpSuggestions("search", { reply: (str(args, "reply") ?? "").slice(0, 600), picks: games.slice(0, 60).map(game => ({ game, why: "", matches: [], similar: [] })) });
    selectNavigationSection("explore", "smartSearch");
    setAppScreen("home");
  }
  return {
    total: result.total,
    shown: games.length,
    on_screen: show && games.length ? "Explore › Smart search" : "Not on the player's screen: search again with show: true, or use show_games.",
    ...(narrowed ? { looked_at: result.items.length, note: "max_download_gb and main_genre are applied to the first 200 results of the search, not to the whole catalog: narrow the search if nothing fits." } : {}),
    ...(maxGb != null ? { left_out_without_size: unknownSize } : {}),
    games: games.map(game => ({ ...gameSummary(game), installed: owned.has(game.app_id), ...(sizes ? { download_gb: gb(sizes.get(gameKey(game))) } : {}) })),
  };
}

export const discoverTools: McpTool[] = [
  {
    name: "catalog_search",
    title: "Search the catalog",
    description: "Search Game Access's game catalog like the catalog screen: text, genres, gameplay features (co-op, multiplayer, free, demo...), minimum review score, release years. features [\"demo\"] adds Steam's free demos to the results (they are left out without it) and [\"free\"] keeps only free games; both kinds are installed by Steam (installs_with). Parental controls apply. Each game says whether it is already installed and whether it can be downloaded. Use catalog_filters first to learn valid genre and feature names. genres match ANY of those given; for a theme such as survival or roguelike use tags (all must match).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Words in the game's name." },
        genres: { type: "array", items: { type: "string" }, description: "Genres (names from catalog_filters): the game must have AT LEAST ONE of them, so [\"Survival\",\"Indie\"] returns every Indie game and every Survival one. To require a theme, use tags." },
        tags: { type: "array", items: { type: "string" }, description: "Steam tags the game must ALL have, one word each: survival, roguelike, crafting, zombies, farming, cozy... (matched in the game's tags and name). The way to ask for a theme; combine it with genres: [\"Indie\"] and features." },
        exclude_genres: { type: "array", items: { type: "string" } },
        features: { type: "array", items: { type: "string" }, description: "Gameplay features it must have, e.g. coop, online_multiplayer (keys from catalog_filters)." },
        exclude_features: { type: "array", items: { type: "string" } },
        min_review_score: { type: "number", description: "Minimum Steam review percentage, 0-100." },
        release_year_from: { type: "number" },
        release_year_to: { type: "number" },
        released_only: { type: "boolean", description: "Only games already out (early access counts). Set it when looking for games to suggest or show." },
        downloadable_only: { type: "boolean", description: "Only games a source can download now." },
        not_installed: { type: "boolean", description: "Leave out the games the player already has (installed, in the library or in a linked Steam account) and those they disliked: for suggesting new ones." },
        sort: { type: "string", enum: Object.keys(SORTS) },
        main_genre: { type: "string", description: "Only games whose MAIN genre is this one (a name from catalog_filters). Use it when a genre is too broad in Steam's data: \"Racing\" also lists truck and mechanic simulators, main_genre \"Racing\" keeps the racing games." },
        max_download_gb: { type: "number", description: "Only games whose smallest download is at most this many GB (games with no known size are left out)." },
        with_sizes: { type: "boolean", description: "Add download_gb (the smallest download the sources offer) to each game, to compare which is lighter." },
        show: { type: "boolean", description: "Also put the results on the player's screen (Explore › Smart search). Use it when the player wants to see them." },
        reply: { type: "string", description: "With show: one or two sentences to put on top, in the player's language." },
        limit: { type: "number", description: "1-100, default 40. Ask for plenty: the player would rather choose among many." },
        offset: { type: "number" },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    run: search,
  },
  {
    name: "show_games",
    title: "Show games to the player",
    description: "Only games already released or in early access; the others are left out (not_released). Send \"language\", and call again with the same app_ids in the other language to offer both. Put the games you chose on the player's screen: Game Access opens Explore › Smart search with each game's cover and your reason, and the player opens any of them to see its video, reviews and the Download button. Use it as the way to present suggestions, after catalog_search and player_taste: the player is often away from the PC screen, so also say the names in your own answer. The player asked for something specific, so a very short \"why\" is enough; instead of justifying, list in \"matches\" each thing they asked for (arcade, cars, family, local multiplayer...) with whether the game meets it; the long study is for suggest_games. Games the player already has or disliked are left out by Game Access. Up to 60 games, best first (show every one that fits, not just a few); each app_id must come from catalog_search. Each card has Like and Dislike buttons the player uses to correct your criterion. Replaces whatever was shown before (the page keeps it until your next search).",
    inputSchema: {
      type: "object",
      properties: {
        reply: { type: "string", description: "Two or three friendly sentences to show on top: what you understood of the request." },
        language: LANGUAGE_SCHEMA,
        games: {
          type: "array", maxItems: 60,
          items: {
            type: "object",
            properties: {
              app_id: { type: "number" },
              why: { type: "string", description: "A few words, in the language of the call." },
              matches: MATCHES_SCHEMA("Each thing the player asked for, and whether this game meets it."),
              critic: { type: "string", description: "One short line on what critics/players say (use the numbers game_details gave; never invent)." },
              similar_to: { type: "array", items: { type: "string" }, maxItems: 2, description: "Games the player already has that this one is like." },
            },
            required: ["app_id", "why"], additionalProperties: false,
          },
        },
      },
      required: ["games"], additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: async args => {
      const asked = Array.isArray(args.games) ? args.games as Array<Record<string, unknown>> : [];
      if (!asked.length) throw new ToolError('"games" needs at least one game ({ app_id, why })');
      const language = languageOf(args);
      const ids = asked.map(item => num(item, "app_id")).filter((id): id is number => id != null).slice(0, 60);
      const found = await queryCatalogCache({ app_ids: ids, limit: ids.length });
      const byId = new Map(found.items.map(game => [game.app_id, game]));
      const known = await alreadyKnown();
      const skipped: Array<{ app_id: number; name: string; reason: string }> = [];
      const out = await releasedIds(found.items.flatMap(game => game.app_id ? [game.app_id] : []));
      const picks = asked.slice(0, 60).flatMap(item => {
        const game = byId.get(num(item, "app_id") ?? -1);
        if (!game) return [];
        const reason = known(game) ?? (out.has(game.app_id) ? null : "not_released");
        if (reason) { skipped.push({ app_id: gameKey(game), name: game.name, reason }); return []; }
        return [{ game, language, why: (str(item, "why") ?? "").slice(0, 200), matches: matchesOf(item), critics: (str(item, "critic") ?? "").slice(0, 240) || undefined, similar: list(item, "similar_to").slice(0, 2) }];
      });
      if (!picks.length) throw new ToolError(skipped.length ? `None of those can be shown (${skipped.map(item => `${item.name}: ${item.reason}`).join(", ")}). Search for others with catalog_search not_installed: true, released_only: true.` : "None of those app_ids is in the catalog. Use catalog_search to find them.");
      showMcpSuggestions("search", { reply: (str(args, "reply") ?? "").slice(0, 600), language, picks });
      selectNavigationSection("explore", "smartSearch");
      setAppScreen("home");
      const missing = ids.filter(id => !byId.has(id));
      return { shown: picks.length, not_in_catalog: missing, left_out: skipped, screen: "Explore › Smart search" };
    },
  },
  {
    name: "suggest_games",
    title: "Suggest games from the player's profile",
    description: "Only games already released or in early access; the others are left out (not_released). Send \"language\"; the same game may be sent again in the other language. REQUIRED FIRST: call game_access_guide with topic \"suggestions\" and follow its research process (candidates, shortlist, choose the best, research it in depth). Then write a REPORT for each game you studied for this player and put it on the AI suggestions page: a list of reports on the left (one per game, dated) and, for the open one, the game's big picture with panels over it: its Steam score and how it plays, how it meets what the player cares about, the genre radar against the player's profile (drawn by Game Access, do not send it), a fixed presentation of six slides filled with your article (see article), one screenshot per slide, links, and Like / Dislike buttons. Games the player already has (installed, in the library or in a linked Steam account) or disliked are left out (see left_out). Use it when the player asks you to suggest games for them (not for a specific search: that is show_games) or when you find a game that fits. Before: player_taste (their profile and the games they played and liked), catalog_search (not_installed: true) and game_details for each candidate. What you send is ADDED to the reports the player already has (kept between sessions, up to 100, only the player deletes them), so never repeat one: player_taste lists them in already_suggested. Normally send ONE game, the best one after your research (up to 5 only if the player asked for several). The page is a fixed template of six slides: fill every field of article within its length, and do not write markdown in them. voices = real phrases for and against (every game has something bad); critics = the numbers (review percentage and count, Metacritic from game_details; say \"from memory\" for anything else). A report must never say less than a search result: always send matches (what this player cares about, met or not). Add what you can verify: screenshots (Steam image addresses only: https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/<app_id>/... ; others are not shown), videos (title and https link: look for two to four YouTube video reviews or gameplay of the game, in the player's language if there are; they play inside the report) and links (publisher or official page, Co-Optimus, Metacritic). The deliverable is this article with its pictures and sections. A video is an optional extra: only if you can really make a narrated one and publish the file at an https address, send it in video. Never invent quotes, scores, links or videos: leave out what you cannot confirm. Write in the player's language.",
    inputSchema: {
      type: "object",
      properties: {
        reply: { type: "string", description: "Two or three friendly sentences on top: what you understood of the player's taste." },
        language: LANGUAGE_SCHEMA,
        games: {
          type: "array", minItems: 1, maxItems: 5,
          items: {
            type: "object",
            properties: {
              app_id: { type: "number" },
              verdict: { type: "string", description: "One or two sentences: why this game for this player, naming what they like. Shown under the title." },
              article: ARTICLE_SCHEMA,
              good: { type: "string", description: "Optional: what critics and players praise, under 60 words (the voices already show it)." },
              bad: { type: "string", description: "Optional: what they criticise, under 50 words (the voices already show it)." },
              critics: { type: "string", description: "The numbers: review percentage and count, Metacritic, as game_details gave them." },
              matches: MATCHES_SCHEMA("Each thing this player cares about (from their profile or request), and whether this game meets it."),
              screenshots: { type: "array", items: { type: "string" }, maxItems: 8, description: "Steam screenshot addresses only (in-game pictures, not art or capsules), exactly 6 when you can: one per slide, in order (cover, why you, how it plays, if you come from, what is said, verdict). Pick varied, colourful ones that show play." },
              video: { type: "string", description: "A narrated video review you made: a direct https link to the .mp4 or .webm file (not a web page such as YouTube; those go in videos), or, only when you run on this PC, its full path. Up to 700 MB. Game Access downloads it into the report. Only if it exists." },
              videos: { type: "array", maxItems: 4, items: { type: "object", properties: { title: { type: "string" }, url: { type: "string", description: "https link, e.g. YouTube." } }, required: ["title", "url"], additionalProperties: false } },
              links: { type: "array", maxItems: 5, items: { type: "object", properties: { label: { type: "string", description: "Publisher page, Co-Optimus, Metacritic..." }, url: { type: "string" } }, required: ["label", "url"], additionalProperties: false } },
              pros: { type: "array", items: { type: "string" }, maxItems: 3, description: "Optional short list, used when there is no good text." },
              cons: { type: "array", items: { type: "string" }, maxItems: 3, description: "Optional short list, used when there is no bad text." },
              similar_to: { type: "array", items: { type: "string" }, maxItems: 3, description: "Names of games the player already has or played that this one is like (from player_taste), if any." },
            },
            required: ["app_id", "verdict", "matches", "article", "critics", "screenshots"], additionalProperties: false,
          },
        },
      },
      required: ["games"], additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: async args => {
      const asked = Array.isArray(args.games) ? args.games as Array<Record<string, unknown>> : [];
      if (!asked.length) throw new ToolError('"games" needs at least one game');
      const language = languageOf(args);
      const ids = asked.map(item => num(item, "app_id")).filter((id): id is number => id != null).slice(0, 5);
      const found = await queryCatalogCache({ app_ids: ids, limit: ids.length });
      const byId = new Map(found.items.map(game => [game.app_id, game]));
      const lines = (item: Record<string, unknown>, key: string) => list(item, key).map(line => line.slice(0, 240)).slice(0, 3);
      const known = await alreadyKnown();
      const skipped: Array<{ app_id: number; name: string; reason: string }> = [];
      const kept = new Map((await savedSuggestions()).map(entry => [entry.app_id, entry.languages]));
      const out = await releasedIds(found.items.flatMap(game => game.app_id ? [game.app_id] : []));
      const picks = asked.slice(0, 5).flatMap(item => {
        const game = byId.get(num(item, "app_id") ?? -1);
        if (!game) return [];
        // A kept report takes a version in a language it does not have yet; anything else would repeat it.
        const earlier = kept.get(gameKey(game));
        const repeated = earlier && (!language || earlier.includes(language));
        const reason = known(game) ?? (out.has(game.app_id) ? null : "not_released") ?? (repeated ? "already_suggested" : null);
        if (reason) { skipped.push({ app_id: gameKey(game), name: game.name, reason }); return []; }
        return [{ game, language, why: (str(item, "verdict") ?? "").slice(0, 500), pros: lines(item, "pros"), cons: lines(item, "cons"), critics: (str(item, "critics") ?? "").slice(0, 500), similar: list(item, "similar_to").slice(0, 3), matches: matchesOf(item), report: reportOf(item), video: str(item, "video")?.trim() || undefined }];
      });
      if (!picks.length) throw new ToolError(skipped.length ? `None is new for the player: ${skipped.map(item => `${item.name} (${item.reason})`).join(", ")}. Pick others with catalog_search not_installed: true.` : "None of those app_ids is in the catalog. Use catalog_search to find them.");
      await addMcpSuggestions(picks, (str(args, "reply") ?? "").slice(0, 600));
      // A video takes a while to download: the report is up already and the video joins it when it arrives.
      const videos = picks.filter(pick => pick.video);
      for (const pick of videos) void attachMcpReportVideo(gameKey(pick.game), pick.video!, language);
      selectNavigationSection("explore", "aiSuggestions");
      setAppScreen("home");
      return { added: picks.length, kept_in_total: savedSuggestionIds().length, not_in_catalog: ids.filter(id => !byId.has(id)), left_out: skipped, videos_downloading: videos.length, screen: "Explore › AI suggestions" };
    },
  },
  {
    name: "remove_suggestions",
    title: "Delete suggestions",
    description: "Delete reports from the AI suggestions page: some (app_ids, see player_taste.already_suggested) or all of them. With \"language\", only that version of each; a report with no other version goes away. Only when the player asks. Game Access asks the player to confirm.",
    inputSchema: {
      type: "object",
      properties: {
        app_ids: { type: "array", items: { type: "number" }, description: "The reports to delete." },
        all: { type: "boolean", description: "Every report. Instead of app_ids." },
        language: { type: "string", enum: [...LANGUAGES], description: "Delete only the version in this language." },
        reason: { type: "string", description: "Why, in the player's language: shown in the question." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
    run: async args => {
      const all = bool(args, "all") ?? false;
      const ids = Array.isArray(args.app_ids) ? args.app_ids.filter((id): id is number => typeof id === "number") : [];
      if (all === Boolean(ids.length)) throw new ToolError('Send "app_ids" or "all": true, one of the two.');
      const language = languageOf(args);
      const kept = await savedSuggestions();
      const chosen = kept.filter(entry => (all || ids.includes(entry.app_id)) && (!language || entry.languages.includes(language)));
      const notFound = ids.filter(id => !chosen.some(entry => entry.app_id === id));
      if (!chosen.length) throw new ToolError(language ? `No kept suggestion matching that has a "${language}" version.` : "No kept suggestion matches. See player_taste.already_suggested.");
      const one = chosen.length === 1 ? chosen[0] : undefined;
      const action = one ? (language ? "mcpActRemoveSuggestionLanguage" : "mcpActRemoveSuggestion") : (language ? "mcpActRemoveSuggestionsLanguage" : "mcpActRemoveSuggestions");
      await askPlayer(one?.game ?? { id: 0, name: one?.name ?? "" } as CatalogGame, action, str(args, "reason"), "danger", { count: String(chosen.length), language: (language ?? "").toUpperCase() });
      removeMcpSuggestions(chosen.map(entry => entry.app_id), language);
      return { removed: chosen.map(entry => ({ app_id: entry.app_id, name: entry.name })), not_found: notFound, kept_in_total: savedSuggestionIds().length };
    },
  },
  {
    name: "catalog_filters",
    title: "Catalog genres and features",
    description: "The genre names and gameplay feature keys catalog_search accepts.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: async () => ({
      genres: await loadCatalogGenreNames(),
      features: LIBRARY_FEATURE_OPTIONS.map(option => ({ key: option.key, label: option.label })),
      sorts: Object.keys(SORTS),
    }),
  },
  {
    name: "game_details",
    title: "A game's details",
    description: "Everything Game Access knows about one game by its Steam app_id: description, genres, tags, players, reviews, and, download_gb (the smallest download its sources offer) and, if it is in the library, its size, plays and state.",
    inputSchema: { type: "object", properties: { app_id: { type: "number" } }, required: ["app_id"], additionalProperties: false },
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: async args => {
      const appId = num(args, "app_id");
      if (appId == null) throw new ToolError('"app_id" is needed');
      const game = await catalogGame(appId);
      const entry = libraryScanState().games.find(row => row.app_id === appId);
      const sizes = await downloadSizes([game]);
      return {
        ...gameSummary(game),
        download_gb: gb(sizes.get(gameKey(game))),
        categories: game.categories ?? [],
        developers: game.developers ?? [],
        publishers: game.publishers ?? [],
        players: { min: game.min_players ?? null, max: game.max_players ?? null, local_max: game.local_players_max ?? null, online_max: game.online_players_max ?? null },
        metacritic: game.metacritic_score ?? null,
        required_age: game.required_age ?? null,
        steam_url: game.steam_url ?? null,
        sources: game.download_source_names ?? game.source_names ?? [],
        library: entry ? {
          installed: entry.installed, state: entry.state, size_gb: gb(entry.size_bytes), plays: entry.plays ?? 0,
          last_played: entry.last_played ?? null, frozen: entry.frozen ?? null,
        } : null,
      };
    },
  },
  {
    name: "player_taste",
    title: "What the player likes",
    description: "The player's taste as raw data, nothing interpreted: the profile they wrote for AI suggestions (liked and disliked genres, single or multiplayer, their own words), the games they marked with thumbs up or down, and their most played installed games with the hours they played. Decide what it means yourself. Use it before suggesting games. For a library article, use magazine_shortlist and evidence keys. steam_history contains measured hours even for uninstalled games. most_played.hours may include estimates from starts.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: async () => {
      if (!libraryScanState().summary) await scanLibrary();
      const ratings = readRatings();
      const names = loadTasteNames();
      // Each marked game with its app_id, so a report can name it by id (your_games) and Game Access draws it.
      const ratedIds = Object.keys(ratings).map(Number).filter(id => id > 0);
      const known = ratedIds.length ? await queryCatalogCache({ game_ids: ratedIds, limit: ratedIds.length }).then(found => new Map(found.items.map(game => [game.id, game]))).catch(() => new Map<number, CatalogGame>()) : new Map<number, CatalogGame>();
      const rated = (value: 1 | -1) => Object.entries(ratings).filter(([, rating]) => rating === value)
        .map(([id]) => { const game = known.get(Number(id)); return { name: game?.name ?? names[Number(id)] ?? `#${id}`, app_id: game?.app_id ?? null }; });
      const played = libraryScanState().games.filter(game => game.installed && (game.plays ?? 0) > 0)
        .sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0)).slice(0, 15)
        .map(game => ({ app_id: game.app_id, name: game.name, plays: game.plays ?? 0, hours: game.app_id ? Math.round(hoursPlayed(game.app_id, game.app_id) * 10) / 10 : null, last_played: game.last_played ?? null }));
      return {
        profile: describeProfile(loadAiProfile()),
        liked_games: rated(1),
        disliked_games: rated(-1),
        most_played: played,
        steam_history: mostPlayed(40).map(row => {
          const game = libraryScanState().games.find(g => g.app_id === row.app_id);
          return { ...row, hours: Math.round(row.hours * 10) / 10, name: game?.name ?? null, installed: game?.installed ?? null };
        }),
        evidence: gameSignals(ratings, names),
        // Suggestions already on the player's AI suggestions page (kept between sessions): do not repeat them.
        already_suggested: savedSuggestionIds(),
        // The languages each kept report has, and the one the player reads now.
        suggestion_languages: Object.fromEntries((await savedSuggestions()).map(entry => [entry.app_id, entry.languages])),
        app_language: getAppLocale(),
      };
    },
  },
];
