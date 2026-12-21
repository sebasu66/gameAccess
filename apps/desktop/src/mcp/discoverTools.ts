import { AXES, playerRadar } from "../tasteRadar";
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
import { buildTasteProfile, loadTasteNames, type Ratings } from "../tasteProfile";
import type { CatalogGame } from "../types";
import { steamFreeKind } from "../freeSteamGames";
import { setAppScreen } from "../appScreen";
import { addMcpSuggestions, gameKey, savedSuggestionIds, showMcpSuggestions, type McpMatch, type McpReport } from "../mcpSuggestions";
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

const readRatings = (): Ratings => { try { return JSON.parse(localStorage.getItem("gameaccess:preferences") || "{}") as Ratings; } catch { return {}; } };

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
function reportOf(item: Record<string, unknown>): McpReport {
  const text = (key: string, max: number) => (str(item, key) ?? "").trim().slice(0, max) || undefined;
  const objects = (key: string) => (Array.isArray(item[key]) ? item[key] as Array<Record<string, unknown>> : []).filter(entry => entry && typeof entry === "object");
  const pct = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : undefined;
  const axes = objects("axes").flatMap(entry => { const label = str(entry, "label"); const value = pct(entry.value); return label && value != null ? [{ label: label.slice(0, 30), value }] : []; }).slice(0, 5);
  const videos = objects("videos").flatMap(entry => { const title = str(entry, "title"); const url = str(entry, "url")?.trim(); return title && url && WEB_LINK.test(url) ? [{ title: title.slice(0, 120), url }] : []; }).slice(0, 4);
  const links = objects("links").flatMap(entry => { const label = str(entry, "label"); const url = str(entry, "url")?.trim(); return label && url && WEB_LINK.test(url) ? [{ label: label.slice(0, 40), url }] : []; }).slice(0, 5);
  return {
    analysis: text("analysis", 3000), good: text("good", 2000), bad: text("bad", 2000), coop: text("coop", 1000),
    affinity: pct(item.affinity), axes: axes.length ? axes : undefined,
    played: list(item, "played").map(name => name.slice(0, 60)).slice(0, 6),
    screenshots: list(item, "screenshots").filter(url => STEAM_IMAGE.test(url)).slice(0, 6),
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
  // Without the ones the player has or disliked: ask for enough more to still fill the page (the query cannot leave them out itself).
  const result = await queryCatalogCache(fresh ? { ...params, limit: Math.min(200, limit + libraryScanState().games.length + 50) } : params);
  const games = result.items.filter(game => !known(game)).slice(0, limit);
  return {
    total: result.total,
    shown: games.length,
    games: games.map(game => ({ ...gameSummary(game), installed: owned.has(game.app_id) })),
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
        released_only: { type: "boolean", description: "Only games already out." },
        downloadable_only: { type: "boolean", description: "Only games a source can download now." },
        not_installed: { type: "boolean", description: "Leave out the games the player already has (installed, in the library or in a linked Steam account) and those they disliked: for suggesting new ones." },
        sort: { type: "string", enum: Object.keys(SORTS) },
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
    description: "Put the games you chose on the player's screen: Game Access opens Explore › Smart search with each game's cover and your reason, and the player opens any of them to see its video, reviews and the Download button. Use it as the way to present suggestions, after catalog_search and player_taste: the player is often away from the PC screen, so also say the names in your own answer. The player asked for something specific, so a very short \"why\" is enough; instead of justifying, list in \"matches\" each thing they asked for (arcade, cars, family, local multiplayer...) with whether the game meets it; the long study is for suggest_games. Games the player already has or disliked are left out by Game Access. Up to 60 games, best first (show every one that fits, not just a few); each app_id must come from catalog_search. Each card has Like and Dislike buttons the player uses to correct your criterion. Replaces whatever was shown before (the page keeps it until your next search).",
    inputSchema: {
      type: "object",
      properties: {
        reply: { type: "string", description: "Two or three friendly sentences to show on top: what you understood of the request." },
        games: {
          type: "array", maxItems: 60,
          items: {
            type: "object",
            properties: {
              app_id: { type: "number" },
              why: { type: "string", description: "A few words, in the player's language." },
              matches: { type: "array", maxItems: 5, description: "Each thing the player asked for, and whether this game meets it.", items: { type: "object", properties: { criterion: { type: "string", description: "Two or three words: arcade, cars, family, local multiplayer..." }, fit: { type: "string", enum: ["yes", "partly", "no"] } }, required: ["criterion", "fit"], additionalProperties: false } },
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
      const ids = asked.map(item => num(item, "app_id")).filter((id): id is number => id != null).slice(0, 60);
      const found = await queryCatalogCache({ app_ids: ids, limit: ids.length });
      const byId = new Map(found.items.map(game => [game.app_id, game]));
      const known = await alreadyKnown();
      const skipped: Array<{ app_id: number; name: string; reason: string }> = [];
      const picks = asked.slice(0, 60).flatMap(item => {
        const game = byId.get(num(item, "app_id") ?? -1);
        if (!game) return [];
        const reason = known(game);
        if (reason) { skipped.push({ app_id: gameKey(game), name: game.name, reason }); return []; }
        const matches = (Array.isArray(item.matches) ? item.matches as Array<Record<string, unknown>> : []).flatMap(entry => {
          const label = str(entry, "criterion"); const fit = str(entry, "fit");
          return label && (fit === "yes" || fit === "partly" || fit === "no") ? [{ label: label.slice(0, 40), fit: fit as McpMatch["fit"] }] : [];
        }).slice(0, 5);
        return [{ game, why: (str(item, "why") ?? "").slice(0, 200), matches, critics: (str(item, "critic") ?? "").slice(0, 240) || undefined, similar: list(item, "similar_to").slice(0, 2) }];
      });
      if (!picks.length) throw new ToolError(skipped.length ? `All of those games are already in the player's library or accounts, or disliked (${skipped.map(item => item.name).join(", ")}). Search for others with catalog_search not_installed: true.` : "None of those app_ids is in the catalog. Use catalog_search to find them.");
      showMcpSuggestions("search", { reply: (str(args, "reply") ?? "").slice(0, 600), picks });
      selectNavigationSection("explore", "smartSearch");
      setAppScreen("home");
      const missing = ids.filter(id => !byId.has(id));
      return { shown: picks.length, not_in_catalog: missing, left_out: skipped, screen: "Explore › Smart search" };
    },
  },
  {
    name: "suggest_games",
    title: "Suggest games from the player's profile",
    description: "Write a REPORT for each game you studied for this player and put it on the AI suggestions page: a list of reports on the left (one per game, dated, with its affinity) and, for the open one, the game's big picture with panels over it: the affinity with the player's profile, why it will like it, what is good and bad, how it plays (co-op), screenshots, videos and links, and Like / Dislike buttons. Games the player already has (installed, in the library or in a linked Steam account) or disliked are left out (see left_out). Use it when the player asks you to suggest games for them (not for a specific search: that is show_games) or when you find a game that fits. Before: player_taste (their profile and the games they played and liked), catalog_search (not_installed: true) and game_details for each candidate. What you send is ADDED to the reports the player already has (kept between sessions, up to 100, only the player deletes them), so never repeat one: player_taste lists them in already_suggested. Pick 1 to 5 games and give each a real report, not three words: analysis = two or three paragraphs on why THIS player will like it, naming the games they played and liked (and put those names in played); good and bad = a paragraph each on what critics and players praise and criticise (every game has something bad); critics = the numbers (review percentage and count, Metacritic from game_details; say \"from memory\" for anything else). Add what you can verify: affinity (0-100) with up to 5 axes, coop notes (what Game Access and Co-Optimus say), screenshots (Steam image addresses only: https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/<app_id>/... ; others are not shown), videos (title and https link, e.g. YouTube gameplay) and links (publisher or official page, Co-Optimus, Metacritic). Never invent quotes, scores, links or videos: leave out what you cannot confirm. Write in the player's language.",
    inputSchema: {
      type: "object",
      properties: {
        reply: { type: "string", description: "Two or three friendly sentences on top: what you understood of the player's taste." },
        games: {
          type: "array", minItems: 1, maxItems: 5,
          items: {
            type: "object",
            properties: {
              app_id: { type: "number" },
              verdict: { type: "string", description: "One or two sentences: why this game for this player, naming what they like. Shown under the title." },
              analysis: { type: "string", description: "The report's main text: two or three paragraphs (separated by a blank line) on why this player will like it, from the games they played and liked, and what may cost them." },
              played: { type: "array", items: { type: "string" }, maxItems: 6, description: "Names of the games the player has that the analysis leans on (from player_taste)." },
              good: { type: "string", description: "What critics and players praise: a paragraph or two." },
              bad: { type: "string", description: "What they criticise: a paragraph. Never empty: every game has something." },
              critics: { type: "string", description: "The numbers: review percentage and count, Metacritic, as game_details gave them." },
              affinity: { type: "number", description: "0-100: how well it fits the player's profile." },
              axes: { type: "array", maxItems: 5, description: "The parts of that affinity, e.g. Co-op 96, Creative 91.", items: { type: "object", properties: { label: { type: "string" }, value: { type: "number", description: "0-100" } }, required: ["label", "value"], additionalProperties: false } },
              coop: { type: "string", description: "Co-op notes: what Game Access says and what Co-Optimus says." },
              screenshots: { type: "array", items: { type: "string" }, maxItems: 6, description: "Steam image addresses only." },
              videos: { type: "array", maxItems: 4, items: { type: "object", properties: { title: { type: "string" }, url: { type: "string", description: "https link, e.g. YouTube." } }, required: ["title", "url"], additionalProperties: false } },
              links: { type: "array", maxItems: 5, items: { type: "object", properties: { label: { type: "string", description: "Publisher page, Co-Optimus, Metacritic..." }, url: { type: "string" } }, required: ["label", "url"], additionalProperties: false } },
              pros: { type: "array", items: { type: "string" }, maxItems: 3, description: "Optional short list, used when there is no good text." },
              cons: { type: "array", items: { type: "string" }, maxItems: 3, description: "Optional short list, used when there is no bad text." },
              similar_to: { type: "array", items: { type: "string" }, maxItems: 3, description: "Names of games the player already has or played that this one is like (from player_taste), if any." },
            },
            required: ["app_id", "verdict", "analysis", "good", "bad", "critics"], additionalProperties: false,
          },
        },
      },
      required: ["games"], additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: async args => {
      const asked = Array.isArray(args.games) ? args.games as Array<Record<string, unknown>> : [];
      if (!asked.length) throw new ToolError('"games" needs at least one game');
      const ids = asked.map(item => num(item, "app_id")).filter((id): id is number => id != null).slice(0, 5);
      const found = await queryCatalogCache({ app_ids: ids, limit: ids.length });
      const byId = new Map(found.items.map(game => [game.app_id, game]));
      const lines = (item: Record<string, unknown>, key: string) => list(item, key).map(line => line.slice(0, 240)).slice(0, 3);
      const known = await alreadyKnown();
      const skipped: Array<{ app_id: number; name: string; reason: string }> = [];
      const kept = new Set(savedSuggestionIds());
      const picks = asked.slice(0, 5).flatMap(item => {
        const game = byId.get(num(item, "app_id") ?? -1);
        if (!game) return [];
        const reason = known(game) ?? (kept.has(gameKey(game)) ? "already_suggested" : null);
        if (reason) { skipped.push({ app_id: gameKey(game), name: game.name, reason }); return []; }
        return [{ game, why: (str(item, "verdict") ?? "").slice(0, 500), pros: lines(item, "pros"), cons: lines(item, "cons"), critics: (str(item, "critics") ?? "").slice(0, 500), similar: list(item, "similar_to").slice(0, 3), report: reportOf(item) }];
      });
      if (!picks.length) throw new ToolError(skipped.length ? `None is new for the player: ${skipped.map(item => `${item.name} (${item.reason})`).join(", ")}. Pick others with catalog_search not_installed: true.` : "None of those app_ids is in the catalog. Use catalog_search to find them.");
      await addMcpSuggestions(picks, (str(args, "reply") ?? "").slice(0, 600));
      selectNavigationSection("explore", "aiSuggestions");
      setAppScreen("home");
      return { added: picks.length, kept_in_total: savedSuggestionIds().length, not_in_catalog: ids.filter(id => !byId.has(id)), left_out: skipped, screen: "Explore › AI suggestions" };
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
    description: "Everything Game Access knows about one game by its Steam app_id: description, genres, tags, players, reviews, and, if it is in the library, its size, plays and state.",
    inputSchema: { type: "object", properties: { app_id: { type: "number" } }, required: ["app_id"], additionalProperties: false },
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: async args => {
      const appId = num(args, "app_id");
      if (appId == null) throw new ToolError('"app_id" is needed');
      const game = await catalogGame(appId);
      const entry = libraryScanState().games.find(row => row.app_id === appId);
      return {
        ...gameSummary(game),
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
    description: "The player's taste: the profile they wrote for AI suggestions (liked and disliked genres, single or multiplayer, their own words), the games they rated with thumbs up or down, the traits Game Access learned from those ratings, and their most played installed games. Use it before suggesting games.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: async () => {
      if (!libraryScanState().summary) await scanLibrary();
      const ratings = readRatings();
      const names = loadTasteNames();
      const rated = (value: 1 | -1) => Object.entries(ratings).filter(([, rating]) => rating === value).map(([id]) => names[Number(id)] ?? `#${id}`);
      const taste = buildTasteProfile(ratings);
      const played = libraryScanState().games.filter(game => game.installed && (game.plays ?? 0) > 0)
        .sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0)).slice(0, 15)
        .map(game => ({ app_id: game.app_id, name: game.name, plays: game.plays ?? 0, last_played: game.last_played ?? null }));
      const radar = playerRadar();
      return {
        genre_groups: AXES.map((axis, i) => ({ id: axis.id, genres: axis.genres, affinity: radar.known[i] ? radar.userValues[i] : null, neutral: 0.5 })),
        profile: describeProfile(loadAiProfile()),
        liked_games: rated(1),
        disliked_games: rated(-1),
        learned_traits: { certainty: Math.round(taste.certainty * 100) / 100, liked: taste.traits.filter(t => t.weight > 0).map(t => t.label), disliked: taste.traits.filter(t => t.weight < 0).map(t => t.label) },
        most_played: played,
        // Suggestions already on the player's AI suggestions page (kept between sessions): do not repeat them.
        already_suggested: savedSuggestionIds(),
      };
    },
  },
];
