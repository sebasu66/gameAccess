/**
 * Going where the player can see it: every page of the app, what the library pages show (filter, order, search) and
 * the library's health as the Library Manager counts it. Navigation is the bar's own (navigation/goToSection.ts).
 */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { isRestricted } from "../accessRole";
import { getAppScreen } from "../appScreen";
import { bigPictureActive } from "../bigPicture";
import { isDownloadHistory } from "../catalog/DigitalDownloadService";
import type { LibraryGame } from "../catalog/DigitalProcessManager";
import { collectionSectionId, getCollections } from "../collections/collections";
import { activeDownloadService } from "../downloads/activeService";
import { getGameSection } from "../gameArea";
import { hasError, isUnfinished, managerListed, needsFix } from "../library-manager/gameState";
import { managerShownNow, requestManagerView, type ManagerFilter, type ManagerSortKey } from "../library-manager/managerRequest";
import { libraryMembership } from "../libraryMembership";
import { openLibraryManager } from "../libraryManagerNav";
import { libraryScanState, scanLibrary } from "../libraryScan";
import { showGameAccessCard } from "../navigation/gameAccessCard";
import { goToSection } from "../navigation/goToSection";
import { getNavigationSelection, playCollection, playLayout, READY_TABS, sectionTab, selectNavigationTab, shellMode, tabReady } from "../navigation/navigationSelection";
import { NAVIGATION, NEW_COLLECTION_SECTION, SECONDARY, type NavigationPlaceId } from "../navigation/navigationTree";
import { getPlayView, setPlayView } from "../playView";
import { bool, num, str, ToolContent, ToolError, type McpTool } from "./tools";

/** Every page of the tree as "place.section"; the player's collections are `play.collection` with their id. */
const PAGES = [
  ...[...NAVIGATION, ...SECONDARY].flatMap(place => place.sections.filter(section => section.id !== NEW_COLLECTION_SECTION).map(section => `${place.id}.${section.id}`)),
  "play.collection",
];

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
/** Time for the page transition and the panel that mounts with it. */
const SETTLE_MS = 900;

/** Where the player is, as the navigation bar marks it. */
export function whereAmI() {
  const screen = getAppScreen();
  const games = getGameSection();
  const selection = getNavigationSelection();
  const place = shellMode(screen, games?.area, selection.homeMode, games?.section);
  const section = place === "manage" ? (games?.section === "downloads" ? "downloads" : selection.manage === "space" ? "space" : "inventory")
    : place === "explore" && screen !== "home" ? "catalog"
    : screen === "kids" ? "parental"
    : selection[place];
  const collection = place === "play" ? playCollection(selection) : null;
  return {
    page: collection ? "play.collection" : `${place}.${section}`,
    collection_id: collection,
    tab: sectionTab(section, selection.tabs) ?? null,
    tabs_available: READY_TABS[section] ?? [],
    library_manager: place === "manage" && section === "inventory" ? managerShownNow() : null,
    play_view: place === "play" ? { layout: playLayout(selection), order: getPlayView().order, favorites_only: getPlayView().favoritesOnly } : null,
  };
}

/** Refuses what the app itself would not open, which otherwise fails silently (appScreen.ts). */
function checkReachable(place: NavigationPlaceId, section: string): void {
  if (bigPictureActive()) throw new ToolError("The player is in Big Screen mode: ask them to leave it first.", "big_screen");
  if (isRestricted() && (place === "manage" || place === "settings")) {
    throw new ToolError(`${place}.${section} is closed by parental control: the parent has to enter their key in Game Access.`, "parental_lock");
  }
}

/** Takes the app to a page and waits for it; the window comes to the front so the player sees it. */
async function navigate(page: string, { tab, appId, collectionId }: { tab?: string; appId?: number; collectionId?: string } = {}): Promise<void> {
  if (!PAGES.includes(page)) throw new ToolError(`Unknown page "${page}". One of: ${PAGES.join(", ")}.`, "bad_argument");
  const [place, name] = page.split(".") as [NavigationPlaceId, string];
  let section = name;
  if (page === "play.collection") {
    const found = getCollections().find(item => item.id === collectionId && !item.draft);
    if (!found) throw new ToolError(`play.collection needs a "collection_id" of an existing collection (collection_design_list).`, "collection_not_found");
    section = collectionSectionId(found.id);
  }
  checkReachable(place, section);
  const wanted = tab ?? (section === "inventory" ? "games" : undefined);
  if (wanted && !tabReady(section, wanted)) throw new ToolError(`${page} has no tab "${wanted}". Tabs: ${(READY_TABS[section] ?? []).join(", ") || "none"}.`, "bad_argument");
  if (isTauri()) void invoke("mcp_show_window").catch(() => undefined);
  if (wanted) selectNavigationTab(place, section, wanted);
  goToSection(place, section);
  // Game Access's pages are cards over its cover: the section alone only lights up the bar.
  if (place === "gameAccess") showGameAccessCard(section === "subscription" ? (wanted === "account" ? "account" : "plan") : section as "news" | "support");
  if (page === "manage.inventory" && appId != null) openLibraryManager(appId);
  await pause(SETTLE_MS);
}

const FILTERS: ManagerFilter[] = ["all", "help", "outside", "errors", "partial", "frozen"];
const SORT_KEYS: ManagerSortKey[] = ["name", "status", "path", "size", "kind", "plays", "idle"];
const oneOf = <T extends string>(args: Record<string, unknown>, key: string, values: readonly T[]): T | undefined => {
  const value = str(args, key);
  if (value === undefined) return undefined;
  if (!(values as readonly string[]).includes(value)) throw new ToolError(`"${key}" must be one of: ${values.join(", ")}.`, "bad_argument");
  return value as T;
};

const named = (game: LibraryGame) => ({ app_id: game.app_id, name: game.name.replace(/_/g, " "), folder: game.folder || null });

export const navigationTools: McpTool[] = [
  {
    name: "app_where",
    title: "Where the player is",
    description: "The page on screen now, its tab, and what the Library Manager or Play are showing (filter, order, search, layout).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: async () => whereAmI(),
  },
  {
    name: "app_screenshot",
    title: "See the player's screen",
    description: "A PNG picture of the Game Access window as it is now (only that window, not the desktop). Use it to see what the player sees before explaining something or after you change what is shown. Errors: screenshot_unavailable.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async () => {
      if (!isTauri()) throw new ToolError("Pictures of the window need the desktop app.", "screenshot_unavailable");
      await invoke("mcp_show_window").catch(() => undefined);
      await pause(400);
      const data = await invoke<string>("mcp_screenshot").catch(failure => { throw new ToolError(`The window could not be captured: ${String(failure)}`, "screenshot_unavailable", "Make sure Game Access is open and not minimized, then retry."); });
      return new ToolContent([{ type: "image", data, mimeType: "image/png" }]);
    },
  },
  {
    name: "app_navigate",
    title: "Go to a page",
    description: "Shows a page of Game Access on the player's screen. manage.inventory is the Library Manager (tabs: games, accounts; app_id highlights that game), manage.space is disk space, disks and moves, manage.downloads the Download Manager (tabs: active, queued, completed); play.all / play.decks / play.hive / play.collection are the library to play from; explore.* the catalog; settings.* the settings (settings.general tabs: games, steam, ai, mcp, options); gameAccess.* news, support and subscription. When the player asks about something, take them to its page as well as answering.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "string", enum: PAGES },
        tab: { type: "string", description: "A tab of that page." },
        app_id: { type: "number", description: "manage.inventory: the game to highlight." },
        collection_id: { type: "string", description: "play.collection: which collection." },
      },
      required: ["page"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: async args => {
      await navigate(str(args, "page") ?? "", { tab: str(args, "tab"), appId: num(args, "app_id"), collectionId: str(args, "collection_id") });
      return whereAmI();
    },
  },
  {
    name: "library_view_set",
    title: "Change what a library page shows",
    description: "Opens the Library Manager (`page: manager`) or Play (`page: play`) and changes what it shows. Manager: filter (all, errors: broken, outside: need fixing, partial: unfinished, frozen: compressed), sort_by with direction, search (words in the name; \"\" clears it). Play: layout (grid, decks, hive), order (last-played, name), favorites_only. Only what is given changes.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "string", enum: ["manager", "play"] },
        filter: { type: "string", enum: FILTERS },
        sort_by: { type: "string", enum: SORT_KEYS, description: "idle: days without playing." },
        direction: { type: "string", enum: ["asc", "desc"] },
        search: { type: "string" },
        layout: { type: "string", enum: ["grid", "decks", "hive"] },
        order: { type: "string", enum: ["last-played", "name"] },
        favorites_only: { type: "boolean" },
      },
      required: ["page"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: async args => {
      const page = oneOf(args, "page", ["manager", "play"] as const);
      if (page === "manager") {
        const filter = oneOf(args, "filter", FILTERS);
        const key = oneOf(args, "sort_by", SORT_KEYS);
        const direction = oneOf(args, "direction", ["asc", "desc"] as const) ?? (key === "size" || key === "plays" || key === "idle" ? "desc" : "asc");
        const search = typeof args.search === "string" ? args.search.trim() : undefined;
        await navigate("manage.inventory");
        requestManagerView({ ...(filter ? { filter } : {}), ...(key ? { sort: { key, dir: direction === "asc" ? 1 as const : -1 as const } } : {}), ...(search !== undefined ? { search } : {}) });
        await pause(300);
      } else if (page === "play") {
        const layout = oneOf(args, "layout", ["grid", "decks", "hive"] as const);
        const order = oneOf(args, "order", ["last-played", "name"] as const);
        const favorites = bool(args, "favorites_only");
        const current = getNavigationSelection().play;
        const section = layout ? { grid: "all", decks: "decks", hive: "hive" }[layout] : current === "decks" || current === "hive" ? current : "all";
        await navigate(`play.${section}`);
        setPlayView({ ...(order ? { order } : {}), ...(favorites !== undefined ? { favoritesOnly: favorites } : {}) });
      } else throw new ToolError('"page" must be manager or play.', "bad_argument");
      return whereAmI();
    },
  },
  {
    name: "library_health",
    title: "Is anything wrong with the library?",
    description: "The library's status as the Library Manager counts it: how many games, which are broken (errors), which need fixing, unfinished downloads, moves cut short and games that did not run when checked. To show the player, call library_view_set with page \"manager\" and the matching filter (errors, outside or partial; all when nothing is wrong).",
    inputSchema: { type: "object", properties: { refresh: { type: "boolean", description: "Scan the games folder again first." } }, additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async args => {
      if (bool(args, "refresh") || !libraryScanState().summary) await scanLibrary();
      const state = libraryScanState();
      if (state.error && !state.summary) throw new ToolError(`The library could not be read: ${state.error}`);
      const downloading = new Set(activeDownloadService().getDownloads().filter(entry => !isDownloadHistory(entry.snapshot.phase)).map(entry => entry.game.app_id ?? entry.snapshot.gameId));
      const inLibrary = new Set(libraryMembership.getGames().map(game => game.app_id ?? game.id));
      const listed = managerListed(state.games, downloading, inLibrary);
      const broken = listed.filter(hasError).map(game => ({ ...named(game), problems: game.issues.filter(issue => issue.code === "error").map(issue => issue.message), error: game.error || null }));
      const needFixing = listed.filter(game => needsFix(game) && !hasError(game)).map(game => ({ ...named(game), problems: game.issues.map(issue => issue.message) }));
      const unfinished = listed.filter(isUnfinished).map(named);
      const cutMoves = listed.filter(game => game.move_pending).map(game => ({ ...named(game), percent: Math.floor(game.move_pending!.percent) }));
      const cantRun = listed.filter(game => game.run_check?.state === "cantRun").map(game => ({ ...named(game), detail: game.run_check!.detail, checked_at: game.run_check!.at }));
      return {
        healthy: !broken.length && !needFixing.length && !unfinished.length && !cutMoves.length && !cantRun.length,
        games: listed.length,
        compressed: listed.filter(game => game.frozen).length,
        downloading_now: downloading.size,
        broken, need_fixing: needFixing, unfinished_downloads: unfinished, moves_cut_short: cutMoves, did_not_run: cantRun,
      };
    },
  },
];
