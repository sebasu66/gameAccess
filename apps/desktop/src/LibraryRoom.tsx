import { catalogParamsFromFilters, useCatalogGenreNames } from "./catalogFilterParams";
import { SCREEN_CHANGE_EVENT, setAppScreen } from "./appScreen";
import { REQUEST_GAMES_VIEW_EVENT, setGamesView, type GamesView } from "./gameArea";
import { manageGame } from "./manageGame";
import { useLibraryDownloads } from "./useLibraryDownloads";
import RenderProbe from "./RenderProbe";
import { useLibraryGames } from "./libraryMembership";
import { applyInstalledSnapshot, STORAGE_SNAPSHOT_EVENT } from "./libraryStorageSnapshot";
import { setPlayFavoritesOnly, setPlayOrder, usePlayView } from "./playView";
import { playCollection, playLayout, selectNavigationSection, useNavigationSelection } from "./navigation/navigationSelection";
import { collectionSectionId, findCollection, gamesOfCollection, layoutHasGrid, openCollectionEditor, orderedForGrid, openCollectionStudio, useCollectionEditor, useCollections, useCollectionStudio, useCollectionStudioPart } from "./collections/collections";
import CollectionSettings from "./collections/CollectionSettings";
import { useMissingGames } from "./collections/missingGames";
import { buildLibraryCollection, type CatalogSort, type LibraryLayout, type LibraryView } from "./librarySections";
import { useCatalogQuery } from "./useCatalogQuery";
import { rememberTasteGame } from "./tasteProfile";
import { aiAsk, aiError, signalCount, tasteSignals, useAiSearch, type AiAnswer, type AiError } from "./aiSuggestions";
import { useAppScreen } from "./appScreen";
import { AiSearchAnswer } from "./AiPicks";
import { usePlayHistory } from "./recentGames";
import { GAME_STORAGE_STATE_CHANGED_EVENT } from "./gameStorage";
import { DEFAULT_LIBRARY_FILTERS, INITIAL_CATALOG_FILTERS, findLibraryLetter, filterLibraryGames, LIBRARY_SEARCH_EVENT } from "./librarySearch";
import { applyParentalPolicy } from "./parentalControl";
import { useEffectiveParentalPolicy } from "./ParentalControlSection";
import { useDesktopWindowMaximized } from "./useDesktopWindowMaximized";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { KeyboardEvent } from "react";

import { translate, useI18n } from "./i18n";
import { DESKTOP_IDLE_TIMEOUT_MS, HIGH_FREQUENCY_ACTIVITY_EVENTS, HIGH_FREQUENCY_ACTIVITY_TRAILING_MS, IMMEDIATE_ACTIVITY_EVENTS } from "./desktopIdle";
import DownloadCatalogPanel from "./DownloadCatalogPanel";
import { showNotice } from "./notice/notice";
import { libraryHasNoGames, useLibraryEntry, useLibraryScan } from "./libraryScan";
import { playableGames } from "./playableGames";
import { bigPictureActive, controllerConnected, setBigPictureActive, setBigPictureInput } from "./bigPicture";
import { hideForBigPicture, labelOut, showAfterBigPicture, closeGate, openGate } from "./motion/bigPictureMotion";
import { closeAllPanels } from "./desk/desk";
import { usePluginReady } from "./usePluginReady";
import { withoutSourceFilters } from "./librarySearch";
import { noticeGame } from "./notice/noticeGame";
import { cancelManagedDownload } from "./downloadCancellation";
import { acknowledgeDownloadCompletion, cancelDownloadLifecycle } from "./downloadLifecycle";
import { downloadManager } from "./downloadManager";
import type { ManagedDownloadStatus } from "./downloadTypes";
import { buildActions, EmptyLibraryContent, FeaturePanel, handleActionKey, handleGridKey, LibraryHint, libraryRoomClass, selectedDownload } from "./LibraryRoomParts";
import { gameStateManager } from "./GameStateManager";
import type { DownloadMap, FocusZone } from "./LibraryRoomParts";
import { renderedGridColumns } from "./libraryNavigation";
import BigScreenControls from "./BigScreenControls";
import BigPlayConfirm from "./BigPlayConfirm";
import { useOverlayClose } from "./useOverlayClose";
import OverlayScreenDimmer from "./OverlayScreenDimmer";
import { morphClose, morphOpen, pushCards, releaseCards, restoreSource } from "./motion/detailMorph";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { GUIDE_BUTTON_EVENT } from "./steamGuide";
import { GAME_ENDED_EVENT } from "./gameFocus";
import type { LibrarySearchEventDetail, LibrarySearchFilters } from "./librarySearch";
import { steamDownloadStatus } from "./native";
import { digitalCatalogService } from "./catalog/DigitalCatalog";
import { getCatalogMode } from "./catalogMode";
import { opensOn, startScreenUsed, takeStartCollection } from "./startupPreferences";
import { digitalDownloadService } from "./catalog/DigitalDownloadService";
import GameDetailMenu from "./GameDetailMenu";
import GameInfoCard from "./GameInfoCard";
import { playUiSound } from "./uiSounds";
import type { CatalogGame } from "./types";
import { uiDemo } from "./devDemo/uiDemo";
import { gsap, motionOk } from "./motion/gsap";
import { isHiddenGame, useGameCards, withGameCard } from "./gameCard";

interface LibraryRoomProps {
  toolbarTarget?: HTMLDivElement | null;
  actionsTarget?: HTMLDivElement | null;
  games: CatalogGame[];
  downloads: DownloadMap;
  busy: boolean;
  onPlay: (game: CatalogGame) => void | Promise<void>;
  onDownload: (game: CatalogGame) => void | Promise<void>;
  externalDetailGame?: CatalogGame | null;
  onDetailClose?: () => void;
  preferences?: Record<number, 1 | -1>;
  onPreference?: (gameId: number, value: 1 | -1) => void;
  loading?: boolean;
  catalogUnavailable?: boolean;
  searchFilters?: LibrarySearchFilters;
  onSearchFiltersChange?: (filters: LibrarySearchFilters) => void;
  searchValue?: string;
  onSearchQueryChange?: (query: string) => void;
}


const IDLE_SHOWCASE_ENABLED = false;

/** Another modal is on top of the game's detail (a dialog it opened, on the smoke): Esc is that one's first. */
const otherModalOpen = () => Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"], [role="alertdialog"]'))
  .some(node => !node.classList.contains("ga-detail-dialog") && !node.closest(".ga-detail-overlay") && node.getClientRects().length > 0);

export default function LibraryRoom({ externalDetailGame: externalDetailGameProp = null, onDetailClose, toolbarTarget, actionsTarget, games, downloads, busy, onPlay, onDownload, preferences = {}, onPreference = () => undefined, loading = false, catalogUnavailable = false, searchFilters = DEFAULT_LIBRARY_FILTERS, onSearchFiltersChange = () => undefined, searchValue = "", onSearchQueryChange = () => undefined }: LibraryRoomProps) {
  const { locale, t } = useI18n();
  const rootRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const actionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const idleTimerRef = useRef<number | null>(null);
  const showcaseEnteredRef = useRef(false);
  const completionHandlingRef = useRef(new Set<string>());

  const [selectedGameId, setSelectedGameId] = useState<number | null>(() => games[0]?.id ?? null);
  const [focusZone, setFocusZone] = useState<FocusZone>("grid");
  const [actionIndex, setActionIndex] = useState(0);
  const [columns, setColumns] = useState(4);
  // A game opened from inside the catalog that is not in the grid (the banner's newest games) opens like an outside one.
  const [ownDetailGame, setOwnDetailGame] = useState<CatalogGame | null>(null);
  // Stepping through the list picks the game itself (ownDetailGame); a game asked for from outside takes over again.
  const externalDetailGame = ownDetailGame ?? externalDetailGameProp;
  useEffect(() => { setOwnDetailGame(null); }, [externalDetailGameProp?.id]);
  const [detailOpen, setDetailOpen] = useState(Boolean(externalDetailGame));
  useEffect(() => {
    setDetailOpen(Boolean(externalDetailGame));
    setDetailMenu(null);
  }, [externalDetailGame?.id]);
  const [detailMenu, setDetailMenu] = useState<{ game: CatalogGame; x: number; y: number; status?: ManagedDownloadStatus } | null>(null);
  const [infoGame, setInfoGame] = useState<CatalogGame | null>(null);
  const detailCloseRef = useRef<HTMLButtonElement>(null);
  const detailDialogRef = useRef<HTMLDivElement>(null);
  const [showcaseMode, setShowcaseMode] = useState(false);
  const { managedDownloads, setManagedDownloads, trackedAppIds, setTrackedAppIds,
    completionQueue, setCompletionQueue, effectiveDownloads, persistCompletion } = useLibraryDownloads(games, downloads);
  const [searchQuery, setSearchQuery] = useState("");
  const [libraryView, setLibraryView] = useState<LibraryView>(() => opensOn("library") ? (getCatalogMode() === "digital" ? "library" : "installed") : "catalog");
  useEffect(() => startScreenUsed("library"), []);
  // La colección marcada como página de inicio: la primera vez que se abre la biblioteca, va a ella.
  useEffect(() => {
    const id = takeStartCollection();
    if (id && findCollection(id)) selectNavigationSection("play", collectionSectionId(id));
  }, []);
  // The Catalog and Library areas (gameArea.ts) are the two views of this grid: they are asked for and reported here.
  useEffect(() => { setGamesView(libraryView === "catalog" ? "catalog" : "library"); }, [libraryView]);
  useEffect(() => {
    const show = (event: Event) => {
      const next = (event as CustomEvent<{ view?: GamesView }>).detail?.view;
      if (next === "catalog") setLibraryView("catalog");
      else if (next === "library") setLibraryView(current => current === "catalog" ? (getCatalogMode() === "digital" ? "library" : "installed") : current);
    };
    window.addEventListener(REQUEST_GAMES_VIEW_EVENT, show);
    return () => window.removeEventListener(REQUEST_GAMES_VIEW_EVENT, show);
  }, []);
  const [catalogSort, setCatalogSort] = useState<CatalogSort>("steam-popularity");
  // Play's order and its favourites filter are controls of this grid, beside the search and the filters
  // (CatalogFilterToolbar); they were submodes of the navigation tree until Seba saw what they are (2026-11-19).
  const { order: libraryOrder, favoritesOnly } = usePlayView();
  // La vista de la biblioteca **la manda la navegación**, no esta pantalla: la grilla, los mazos y la colmena son
  // páginas hermanas de Jugar y cada una tiene su lugar en el menú (Seba, 2026-11-27). El selector de la barra
  // sigue estando, pero ahora elige la sección, así el menú y la pantalla no pueden discrepar.
  const navigationSelection = useNavigationSelection();
  // Big Screen tiene su propia vista (Seba, 2026-11-30): la grilla de lo que se puede jugar, sin la distribución, la
  // colección, la búsqueda ni los filtros que estuvieran puestos. Al salir, todo vuelve como estaba.
  const [bigScreen, setBigScreen] = useState(false);
  const libraryLayout = bigScreen ? "grid" : playLayout(navigationSelection);
  // Cada colección del jugador es una página de Jugar: la grilla, pero con sus juegos nada más (Seba, 2026-11-27).
  const collections = useCollections();
  const openCollection = bigScreen ? null : playCollection(navigationSelection);
  const collection = openCollection ? collections.find(item => item.id === openCollection) : undefined;
  // La segunda columna de la barra, abierta sobre la colección que se está cambiando. Se cierra sola al irse a otra
  // página: lo que edita ya no está a la vista.
  const editingId = useCollectionEditor();
  useEffect(() => { if (editingId && editingId !== openCollection) openCollectionEditor(null); }, [editingId, openCollection]);
  // El editor de la plantilla, un diálogo sobre la colección que se está mirando.
  const studioId = useCollectionStudio();
  const studioPart = useCollectionStudioPart();
  const designing = studioId && studioId === openCollection ? collection : studioId ? collections.find(item => item.id === studioId && item.draft === true) : undefined;
  useEffect(() => { if (studioId && studioId !== openCollection && !collections.some(item => item.id === studioId && item.draft)) openCollectionStudio(null); }, [studioId, openCollection, collections]);
  const isWindowMaximized = useDesktopWindowMaximized();
  const [confirmGame, setConfirmGame] = useState<CatalogGame | null>(null);
  /**
   * Big picture mode (bigPicture.ts): with a controller or with keyboard and mouse (Seba, 2026-11-10). Entering closes
   * the panels and the game detail and shows the library; downloads keep going. F11, this button, Esc and the
   * controller's Menu button leave it, after asking (BigExitConfirm, in BigScreenControls).
   */
  // The change is animated (motion/bigPictureMotion.ts): a second press while it runs is ignored.
  const bigScreenChanging = useRef(false);
  const toggleBigScreen = async () => {
    if (bigScreenChanging.current) return;
    const next = !bigScreen;
    if (next && libraryHasNoGames()) {
      showNotice({ tone: "info", title: t("emptyLibraryTitle"), text: t("emptyLibraryBigPicture"), timer: true });
      return;
    }
    // It starts in controller mode when one is connected (on-screen keyboard, the controller's buttons on screen);
    // the last input used decides from then on.
    if (next) setBigPictureInput((await controllerConnected()) ? "pad" : "keyboard");
    bigScreenChanging.current = true;
    // One step after the other (motion/bigPictureMotion.ts): the controls slide off, the opening's gate closes while the
    // window and the grid change behind it, then opens on the mode. Leaving runs the same way back.
    if (next) {
      // From another screen (home, kids, settings) the mode goes to the games grid (Seba, 2026-11-05).
      // Asked even when the games show: a change to another screen may still be on its way (setAppScreen ignores a repeat).
      setAppScreen("games");
      closeAllPanels();
      setDetailMenu(null);
      setDetailOpen(false);
      await hideForBigPicture();
    } else await labelOut();
    await closeGate(next ? "enter" : "leave");
    if (next) setLibraryView(getCatalogMode() === "digital" ? "library" : "installed");
    setBigPictureActive(next);
    setBigScreen(next);
    try {
      // The whole screen, taskbar included; leaving puts the window back as it was (window_fit.rs).
      if ("__TAURI_INTERNALS__" in window) await invoke("window_set_big_screen", { on: next });
      // In a browser the request can stay unanswered (an embedded view): the gate opens anyway after a moment.
      else if (next) await Promise.race([document.documentElement.requestFullscreen?.(), new Promise(done => window.setTimeout(done, 1500))]);
      else if (document.fullscreenElement) await Promise.race([document.exitFullscreen(), new Promise(done => window.setTimeout(done, 1500))]);
    } catch { /* The large, controller-friendly layout still works windowed. */ }
    await openGate(next ? "enter" : "leave");
    if (!next) await showAfterBigPicture();
    bigScreenChanging.current = false;
  };
  // The controller's Xbox button (steamGuide.ts): Game Access comes to the front and opens big picture mode.
  const toggleBigScreenRef = useRef(toggleBigScreen);
  toggleBigScreenRef.current = toggleBigScreen;
  const bigScreenRef = useRef(bigScreen);
  bigScreenRef.current = bigScreen;
  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    let live = true, stop: (() => void) | undefined;
    void listen(GUIDE_BUTTON_EVENT, () => { if (!bigScreenRef.current) void toggleBigScreenRef.current(); }).then(unlisten => { if (live) stop = unlisten; else unlisten(); }).catch(() => undefined);
    return () => { live = false; stop?.(); };
  }, []);
  // The controller's button started the app with it closed (steam_guide.rs): it opens in the mode, once the games are in.
  useEffect(() => {
    if (loading || !("__TAURI_INTERNALS__" in window)) return;
    void invoke<boolean>("steam_guide_opened_by_button").then(opened => { if (opened) void toggleBigScreenRef.current(); }).catch(() => undefined);
  }, [loading]);
  useEffect(() => {
    document.body.classList.toggle("ga-big-screen", bigScreen);
    // The cleanup runs on every change too, so the current value is set here again after it.
    setBigPictureActive(bigScreen);
    return () => { document.body.classList.remove("ga-big-screen"); setBigPictureActive(false); };
  }, [bigScreen]);
  // Big picture mode stays on through a game: a fullscreen game minimizes Game Access, and the window comes back
  // without its fullscreen. Whenever the window returns (the game ended, it got the focus or became visible) while the
  // mode is on, it goes fullscreen again.
  useEffect(() => {
    if (!bigScreen || !("__TAURI_INTERNALS__" in window)) return;
    let timer = 0;
    const restore = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (bigPictureActive()) void invoke("window_set_big_screen", { on: true }).catch(() => undefined);
      }, 250);
    };
    const visible = () => { if (document.visibilityState === "visible") restore(); };
    window.addEventListener("focus", restore);
    document.addEventListener("visibilitychange", visible);
    let unlisten: (() => void) | null = null, live = true;
    void listen(GAME_ENDED_EVENT, restore).then(stop => { if (live) unlisten = stop; else stop(); }).catch(() => undefined);
    return () => { live = false; window.clearTimeout(timer); window.removeEventListener("focus", restore); document.removeEventListener("visibilitychange", visible); unlisten?.(); };
  }, [bigScreen]);


  // Changing between catalog and library: the new view turns in from the side it comes from (3D slide).
  const previousView = useRef(libraryView);
  useEffect(() => {
    const before = previousView.current;
    previousView.current = libraryView;
    const host = rootRef.current?.querySelector<HTMLElement>(".library-room-catalog");
    if (!host || before === libraryView || !motionOk()) return;
    const into = libraryView === "catalog" ? -1 : 1;
    const tween = gsap.fromTo(host, { xPercent: 30 * into, rotationY: -28 * into, opacity: 0, transformPerspective: 1800, transformOrigin: into > 0 ? "100% 50%" : "0% 50%" },
      { xPercent: 0, rotationY: 0, opacity: 1, duration: .9, ease: "expo.out", clearProps: "transform,opacity" });
    return () => { tween.kill(); };
  }, [libraryView]);
  const isCatalog = libraryView === "catalog";
  const nativeCatalog = typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || uiDemo());
  const activeQuery = bigScreen ? "" : (searchValue || searchQuery || "").trim();
  const genreNames = useCatalogGenreNames();
  // The parental policy wins over the player's filters in every view (catalog, library, favorites).
  const parentalPolicy = useEffectiveParentalPolicy();
  // Without a ready source plugin there are no download sources to filter by (librarySearch.withoutSourceFilters).
  const pluginReady = usePluginReady();
  const visibleFilters = useMemo(() => {
    const chosen = bigScreen ? DEFAULT_LIBRARY_FILTERS : searchFilters;
    return applyParentalPolicy(pluginReady === false ? withoutSourceFilters(chosen) : chosen, parentalPolicy);
  }, [bigScreen, searchFilters, parentalPolicy, pluginReady]);
  const catalogBase = useMemo(() => ({
    ...catalogParamsFromFilters(activeQuery, visibleFilters, genreNames),
    sort_by: catalogSort,
    sort_direction: catalogSort === "name" ? "asc" as const : "desc" as const,
  }), [activeQuery, visibleFilters, genreNames, catalogSort]);
  const catalogQuery = useCatalogQuery({ ...catalogBase, limit: 1000, enabled: isCatalog });
  // AI search (Seba, 2026-11-05, Plus only): the catalog shows only the AI's answer to what the player writes or, with
  // nothing written, to their profile (aiSuggestions.ts). Asked on the games screen, so editing the profile asks nothing.
  const aiSearch = useAiSearch();
  const aiMode = aiSearch.on && isCatalog;
  const appScreen = useAppScreen();
  // Como en Steam: al irse de los juegos, la búsqueda no queda esperando.
  useEffect(() => { if (appScreen !== "games") { setSearchQuery(""); onSearchQueryChange(""); } }, [appScreen]); // eslint-disable-line react-hooks/exhaustive-deps
  // La búsqueda y los filtros son de cada lista (la tienda, la grilla, una colección…; Seba, 2026-12-10): al pasar a
  // otra, la búsqueda se borra y cada una recupera los filtros que se le habían puesto.
  const searchScope = libraryView === "catalog" ? "catalog" : `${libraryView}:${navigationSelection.play}:${navigationSelection.manage}`;
  const searchedIn = useRef(searchScope);
  const filtersByList = useRef(new Map<string, typeof searchFilters>());
  useEffect(() => {
    if (searchedIn.current === searchScope) return;
    filtersByList.current.set(searchedIn.current, searchFilters);
    searchedIn.current = searchScope;
    onSearchFiltersChange(filtersByList.current.get(searchScope) ?? { ...INITIAL_CATALOG_FILTERS });
    setSearchQuery("");
    onSearchQueryChange("");
  }, [searchScope]); // eslint-disable-line react-hooks/exhaustive-deps
  const aiAsking = aiMode && aiSearch.connected && appScreen === "games";
  const [aiResult, setAiResult] = useState<{ answer: AiAnswer | null; error: AiError | null; busy: boolean; idle: boolean } | null>(null);
  useEffect(() => {
    if (!aiAsking) { setAiResult(null); return; }
    const signals = tasteSignals(preferences);
    if (!activeQuery && !signalCount(signals)) { setAiResult({ answer: null, error: null, busy: false, idle: true }); return; }
    let alive = true;
    setAiResult({ answer: null, error: null, busy: true, idle: false });
    aiAsk(activeQuery, signals)
      .then(answer => { if (alive) setAiResult({ answer, error: null, busy: false, idle: false }); })
      .catch(reason => { if (alive) setAiResult({ answer: null, error: aiError(reason), busy: false, idle: false }); });
    return () => { alive = false; };
  // Only a new request asks again; a thumb given meanwhile counts on the next one.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiAsking, activeQuery]);
  const aiReasons = useMemo(() => aiMode ? new Map((aiResult?.answer?.picks ?? []).map(pick => [pick.game.id, pick.why])) : undefined, [aiMode, aiResult]);
  // What the catalog showed last for this search, filters and sort: the games on screen keep their places when the
  // order adapts. A new search starts over.

  const history = usePlayHistory();
  const members = useLibraryGames();
  const libraryIds = useMemo(() => new Set(members.map(game => game.app_id ?? game.id)), [members]);
  const hasFavoriteGames = useMemo(() => games.some(game => preferences[game.id] === 1), [games, preferences]);
  const isInstalledGame = useCallback((game: CatalogGame) => {
    const state = gameStateManager.resolve(game.app_id ? effectiveDownloads[game.app_id] : effectiveDownloads[game.id]);
    return state.installed || state.prepared;
  }, [effectiveDownloads]);
  const ownedIds = useMemo(() => new Set(games.map(game => game.app_id ?? game.id)), [games]);
  const isInLibraryGame = useCallback((game: CatalogGame) => {
    const id = game.app_id ?? game.id;
    return libraryIds.has(id) || ownedIds.has(id) || isInstalledGame(game);
  }, [libraryIds, ownedIds, isInstalledGame]);
  const gameCards = useGameCards();
  // La biblioteca como la ve el jugador —con el nombre que le puso y sin los juegos que escondió—, **sin el filtro
  // del buscador**. La colmena se arma con esto: su panal son los seis géneros de todo lo que tiene, y el buscador
  // apunta al juego en vez de rehacer el panal (Seba, 2026-11-27).
  const libraryGames = useMemo(
    () => games.filter(game => !isHiddenGame(game, gameCards)).map(game => withGameCard(game, gameCards)),
    [games, gameCards],
  );
  // «Jugar» muestra solo lo instalado; el resto está en el gestor de librería (playableGames.ts).
  const scan = useLibraryScan();
  const playGames = useMemo(() => playableGames(libraryGames, effectiveDownloads, scan.games), [libraryGames, effectiveDownloads, scan.games]);
  const readingLibrary = scan.scanning && !scan.summary;
  // Los que la colección muestra sin tenerlos (collections/missingGames.ts), para su página y para elegirlos.
  const pageMissing = useMissingGames(collection, playGames);
  const designMissing = useMissingGames(designing, playGames);
  const designGames = useMemo(() => designMissing.length ? [...playGames, ...designMissing] : playGames, [playGames, designMissing]);
  const catalogCollection = useMemo(() => {
    if (aiMode && !bigScreen) {
      // Only the AI's games, in the AI's order.
      const found = aiResult?.answer?.picks.map(pick => pick.game) ?? [];
      return { id: "catalog" as const, title: t("aiAskTitle"), description: aiResult?.answer?.reply ?? "", games: found, total: found.length };
    }
    if (libraryView === "catalog") {
      // The grid shows the database answer, even when it is empty. Only without the
      // database (browser preview, tests) or on a query error does it filter what is in memory.
      const memoryOnly = !nativeCatalog || Boolean(catalogQuery.error);
      const queried = memoryOnly ? filterLibraryGames(games, activeQuery, visibleFilters) : catalogQuery.items;
      // The catalog shows every game, the player's own too (Seba, 2026-11-03): a game that was being looked at stays
      // in its place when its download starts, instead of leaving the grid and taking the open detail with it.
      const sourceItems = queried;
      const items = downloadManager.pinGames(sourceItems, effectiveDownloads, trackedAppIds);
      const titles: Record<CatalogSort, string> = {
        "release-date": t("catalogTitleRelease"),
        "steam-popularity": t("catalogTitlePopularity"),
        "steam-review-score": t("catalogTitleScore"),
        "name": t("catalogTitleName"),
      };
      const descriptions: Record<CatalogSort, string> = {
        "release-date": t("catalogDescRelease"),
        "steam-popularity": t("catalogDescPopularity"),
        "steam-review-score": t("catalogDescScore"),
        "name": t("catalogDescName"),
      };
      return {
        id: "catalog" as const,
        title: titles[catalogSort] ?? t("catalogTitleDefault"),
        description: descriptions[catalogSort],
        games: items,
        total: memoryOnly ? sourceItems.length : catalogQuery.total,
      };
    }
    // The library shows each game as the player's card says: its own name, and not in Play when it is hidden.
    // Una colección muestra solo sus juegos que se pueden jugar; en modo edición también (lo que se ve es lo que queda).
    const inPage = collection ? orderedForGrid(gamesOfCollection(pageMissing.length ? [...playGames, ...pageMissing] : playGames, collection), collection) : playGames;
    const nonCatalogGames = filterLibraryGames(inPage, activeQuery, visibleFilters);
    const built = buildLibraryCollection(
      downloadManager.pinGames(nonCatalogGames, effectiveDownloads, trackedAppIds),
      effectiveDownloads,
      preferences,
      history,
      libraryView,
      catalogSort,
      pageMissing.length ? new Set([...libraryIds, ...pageMissing.map(game => game.app_id ?? game.id)]) : libraryIds,
      bigScreen ? "last-played" : libraryOrder,
      !bigScreen && favoritesOnly,
    );
    // El orden de la grilla de una colección lo elige el jugador en sus ajustes: le gana al de la biblioteca.
    return collection && layoutHasGrid(collection.layout) ? { ...built, games: orderedForGrid(built.games, collection) } : built;
  }, [gameCards, libraryGames, playGames, pageMissing, collection, libraryOrder, favoritesOnly, libraryView, catalogQuery.items, catalogQuery.total, catalogQuery.error, catalogSort, games, activeQuery, visibleFilters, effectiveDownloads, trackedAppIds, preferences, history, libraryIds, locale, isInstalledGame, catalogBase, aiMode, aiResult, bigScreen]);
  const displayGames = catalogCollection.games;
  const selectedIndexRaw = displayGames.findIndex((game) => game.id === selectedGameId);
  const selectedIndex = selectedIndexRaw >= 0 ? selectedIndexRaw : 0;
  // Downloads may refer to games outside the current search, collection or catalog.
  const selectedGame = externalDetailGame
    ? games.find(game => game.id === externalDetailGame.id) ?? displayGames.find(game => game.id === externalDetailGame.id) ?? externalDetailGame
    : selectedIndexRaw >= 0 ? displayGames[selectedIndexRaw]
      // An open detail keeps its game when the game leaves the grid (the library view after its download starts, say):
      // the first game of the grid taking its place looked like the app chose another game.
      : detailOpen ? games.find(game => game.id === selectedGameId) ?? displayGames[0] : displayGames[0];
  const selectedGameIdResolved = selectedGame?.id;
  const selectedAppId = selectedGame?.app_id ?? selectedGame?.id;
  const download = selectedDownload(selectedAppId, effectiveDownloads);
  // Selected-game probes and storage events replace stale local completion overlays.
  useEffect(() => {
    if (getCatalogMode() === "digital") return;
    const changed = (event: Event) => {
      const status = (event as CustomEvent<{ status?: ManagedDownloadStatus }>).detail?.status;
      if (!status?.app_id) return;
      setManagedDownloads((current) => ({ ...current, [status.app_id]: status }));
    };
    const snapshot = (event: Event) => setManagedDownloads(current => applyInstalledSnapshot(current, (event as CustomEvent<number[]>).detail));
    window.addEventListener(GAME_STORAGE_STATE_CHANGED_EVENT, changed);
    window.addEventListener(STORAGE_SNAPSHOT_EVENT, snapshot);
    return () => { window.removeEventListener(GAME_STORAGE_STATE_CHANGED_EVENT, changed); window.removeEventListener(STORAGE_SNAPSHOT_EVENT, snapshot); };
  }, []);
  useEffect(() => {
    if (!selectedAppId) return;
    let cancelled = false;
    let pending = false;
    const probe = async () => {
      if (pending) return;
      pending = true;
      try {
        const isDigitalGame = selectedGame && !((selectedGame as any).use_game_access === true || (selectedGame as any).is_game_access === true);
        const status = isDigitalGame
          ? await digitalCatalogService.getStatus(selectedGame!)
          : await steamDownloadStatus(selectedAppId);
        if (!cancelled && status.state !== "unknown") {
          setManagedDownloads((current) => {
            const existing = current[selectedAppId];
            if (
              existing &&
              existing.state === status.state &&
              existing.installed === status.installed &&
              existing.progress === status.progress &&
              existing.job_id === status.job_id
            ) {
              return current;
            }
            return { ...current, [selectedAppId]: status };
          });
        }
      } catch { /* Keep last known state until a successful probe. */ }
      finally { pending = false; }
    };
    const initialDelay = window.setTimeout(() => void probe(), 150);
    const timer = window.setInterval(() => void probe(), 3000);
    return () => {
      cancelled = true;
      window.clearTimeout(initialDelay);
      window.clearInterval(timer);
    };
  }, [selectedAppId]);
  const installed = gameStateManager.resolve(download).installed;
  const activeDownload = downloadManager.isTracked(download);
  const detailDownload = download;
  const selectedEntry = useLibraryEntry(selectedGame?.app_id ?? undefined);
  const installedHere = Boolean(selectedEntry?.installed);
  const actions = useMemo(() => buildActions(selectedGame, download, busy, installedHere), [selectedGame, download, busy, installedHere]);
  const currentCompletion = completionQueue[0];


  useEffect(() => {
    const handleSearch = (event: Event) => {
      const { query } = (event as CustomEvent<LibrarySearchEventDetail>).detail ?? {};
      setSearchQuery(typeof query === "string" ? query : "");
    };
    window.addEventListener(LIBRARY_SEARCH_EVENT, handleSearch);
    return () => window.removeEventListener(LIBRARY_SEARCH_EVENT, handleSearch);
  }, []);

  useEffect(() => {
    if (!displayGames.length) {
      setSelectedGameId(null);
      return;
    }
    if (selectedGameId != null && displayGames.some((game) => game.id === selectedGameId)) return;
    setSelectedGameId(displayGames[0].id);
  }, [displayGames, selectedGameId]);



  const markActivity = useCallback(() => {
    setShowcaseMode(false);
    if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
    // The idle "showcase" (jumping to a random game on its own) is switched off until it is designed properly.
    if (!IDLE_SHOWCASE_ENABLED) return;
    idleTimerRef.current = window.setTimeout(() => {
      setFocusZone("grid");
      setShowcaseMode(true);
    }, DESKTOP_IDLE_TIMEOUT_MS);
  }, []);

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
    markActivity();
    let trailingTimer: number | null = null;
    const immediate = () => markActivity();
    const highFrequency = () => {
      if (trailingTimer !== null) window.clearTimeout(trailingTimer);
      trailingTimer = window.setTimeout(() => { trailingTimer = null; markActivity(); }, HIGH_FREQUENCY_ACTIVITY_TRAILING_MS);
    };
    const visibleAgain = () => { if (document.visibilityState === "visible") markActivity(); };
    for (const eventName of IMMEDIATE_ACTIVITY_EVENTS) window.addEventListener(eventName, immediate, { passive: true });
    for (const eventName of HIGH_FREQUENCY_ACTIVITY_EVENTS) window.addEventListener(eventName, highFrequency, { passive: true });
    document.addEventListener("visibilitychange", visibleAgain);
    return () => {
      if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
      if (trailingTimer !== null) window.clearTimeout(trailingTimer);
      for (const eventName of IMMEDIATE_ACTIVITY_EVENTS) window.removeEventListener(eventName, immediate);
      for (const eventName of HIGH_FREQUENCY_ACTIVITY_EVENTS) window.removeEventListener(eventName, highFrequency);
      document.removeEventListener("visibilitychange", visibleAgain);
    };
  }, [markActivity]);

  useEffect(() => {
    if (!showcaseMode) { showcaseEnteredRef.current = false; return; }
    if (displayGames.length < 2 || showcaseEnteredRef.current) return;
    showcaseEnteredRef.current = true;
    let next = Math.floor(Math.random() * displayGames.length);
    if (next === selectedIndex) next = (next + 1) % displayGames.length;
    setSelectedGameId(displayGames[next]?.id ?? null);
  }, [showcaseMode, displayGames, selectedIndex]);

  useEffect(() => {
    if (!showcaseMode || displayGames.length < 2 || selectedGameIdResolved == null) return;
    const holdMs = 90_000;
    const timer = window.setTimeout(() => {
      let next = Math.floor(Math.random() * displayGames.length);
      if (next === selectedIndex) next = (next + 1) % displayGames.length;
      setSelectedGameId(displayGames[next]?.id ?? null);
    }, holdMs);
    return () => window.clearTimeout(timer);
  }, [showcaseMode, displayGames, selectedGameIdResolved, selectedIndex]);


  useEffect(() => {
    if (!displayGames.length) return;
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => {
      const first = grid.querySelector<HTMLElement>(".library-room-card");
      if (!first) return;
      const shelf = first.closest<HTMLElement>(".library-section-grid") ?? grid;
      setColumns(renderedGridColumns(getComputedStyle(shelf).gridTemplateColumns));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    const shelf = grid.querySelector<HTMLElement>(".library-section-grid");
    if (shelf) observer.observe(shelf);
    measure();
    return () => observer.disconnect();
  }, [displayGames.length, bigScreen]);



  // biome-ignore lint/correctness/useExhaustiveDependencies: A changed selection or primary action resets keyboard action focus.
  useEffect(() => { setActionIndex(0); }, [selectedGameIdResolved, actions[0]?.kind]);

  const moveGrid = (delta: number) => {
    // The shelf reveals the requested card, including the next lazy batch.
    const next = Math.max(0, Math.min(displayGames.length - 1, selectedIndex + delta));
    if (next < 0) return;
    if (next === selectedIndex) return;
    playUiSound("move");
    const gameId = displayGames[next]?.id ?? null;
    setSelectedGameId(gameId);
  };

  const enterActions = () => {
    playUiSound("activate");
    setFocusZone("actions");
    window.requestAnimationFrame(() => actionRefs.current[0]?.focus({ preventScroll: true }));
  };
  const returnToGrid = () => { setFocusZone("grid"); rootRef.current?.focus({ preventScroll: true }); };

  useEffect(() => {
    if (!detailOpen) return;
    const frame = window.requestAnimationFrame(() => detailCloseRef.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [detailOpen]);

  // The detail grows out of its card and folds back into it (docs/TAREA-interfaz-nueva.md T9).
  const detailSource = useCallback(() => {
    if (selectedGameIdResolved == null) return null;
    const card = document.querySelector<HTMLElement>(`[data-library-game-id="${selectedGameIdResolved}"]`);
    return card?.querySelector<HTMLElement>(".library-room-card-art") ?? card;
  }, [selectedGameIdResolved]);
  const detailMorphs = motionOk();
  useLayoutEffect(() => {
    const dialog = detailDialogRef.current, source = detailSource();
    if (!detailOpen || !detailMorphs || !dialog || !source) return;
    pushCards(source);
    const stop = morphOpen(dialog, source);
    // However the detail closes (its own close folds back into the card; big picture, an outside caller or a new
    // outside game just drop it), the card it came from shows again and the pushed cards go back to their places.
    return () => { stop(); restoreSource(source); releaseCards(source); };
  }, [detailOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const { closing: detailClosing, morphing: detailMorphing, close: closeGameDetail } = useOverlayClose(() => {
    setDetailOpen(false);
    setDetailMenu(null);
    setOwnDetailGame(null);
    onDetailClose?.();
    window.requestAnimationFrame(() => {
      const selected = selectedGameIdResolved == null ? null : gridRef.current?.querySelector<HTMLElement>(`[data-library-game-id="${selectedGameIdResolved}"]`);
      (selected ?? rootRef.current)?.focus({ preventScroll: true });
    });
  }, () => {
    const dialog = detailDialogRef.current, source = detailSource();
    if (!detailMorphs || !dialog) return null;
    releaseCards(source);
    return morphClose(dialog, source);
  });

  /** The run dialog is shown on its own: an open game detail closes first (its exit takes 180 ms), then the game starts. */
  const playGame = (game: CatalogGame) => {
    // Big picture mode asks first (BigPlayConfirm).
    if (bigScreen) { setConfirmGame(game); return; }
    if (!detailOpen) return onPlay(game);
    closeGameDetail();
    window.setTimeout(() => void onPlay(game), 200);
  };

  // Choosing another mode (kids, home, settings...) closes the game detail at once (appScreen.ts).
  useEffect(() => {
    const drop = () => { setDetailOpen(false); setDetailMenu(null); setOwnDetailGame(null); onDetailClose?.(); };
    window.addEventListener(SCREEN_CHANGE_EVENT, drop);
    return () => window.removeEventListener(SCREEN_CHANGE_EVENT, drop);
  }, [onDetailClose]);
  // Big picture mode stays on the games, whatever screen something else asks for meanwhile (the start screen settling
  // while the mode comes in, a notice's link).
  useEffect(() => { if (bigScreen && appScreen !== "games") setAppScreen("games"); }, [bigScreen, appScreen]);
  // Big picture mode stays on the library with no detail open, whatever asks otherwise.
  useEffect(() => {
    if (!bigScreen) return;
    if (detailOpen) setDetailOpen(false);
    if (libraryView === "catalog") setLibraryView(getCatalogMode() === "digital" ? "library" : "installed");
  }, [bigScreen, detailOpen, libraryView]);

  // Esc always backs out of a game's detail, even when the focus is not inside the library.
  useEffect(() => {
    if (!detailOpen) return;
    const back = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.repeat) return;
      if (otherModalOpen()) return;
      event.preventDefault();
      if (detailMenu) setDetailMenu(null); else closeGameDetail();
    };
    window.addEventListener("keydown", back);
    return () => window.removeEventListener("keydown", back);
  }, [detailOpen, detailMenu, closeGameDetail]);


  const onAction = (index: number) => {
    setActionIndex(index);
    const action = actions[index];
    if (!action || action.disabled || !selectedGame) return;
    playUiSound("activate");
    if (action.kind === "play") void playGame(selectedGame);
    else if (action.kind === "download") {
      // Without the download plugin the button in that place is "View on Steam".
      const node = actionRefs.current?.[index];
      if (node?.dataset.action === "steam") node.click();
      else void onDownload(selectedGame);
    }
    else if (action.kind === "manage") {
      closeGameDetail();
      manageGame(selectedGame.app_id, selectedGame.id);
    }
  };
  const activateAction = () => onAction(actionIndex);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // Big picture has its own keys (BigScreenControls); F11 enters it from here.
    if (bigPictureActive()) return;
    if (event.key === "F11") { event.preventDefault(); void toggleBigScreen(); return; }
    if (event.key === "Escape" && detailOpen) {
      // A dialog opened from the detail (launch, info card, a confirmation...) closes on its own first.
      if (otherModalOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      if (detailMenu) setDetailMenu(null);
      else closeGameDetail();
      return;
    }
    if (detailOpen && event.key === "Tab") {
      const dialog = document.querySelector<HTMLElement>(".ga-detail-overlay");
      const focusable = Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])') ?? []).filter(node => node.getClientRects().length > 0);
      if (focusable.length) {
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      return;
    }
    // Detail controls use native button/scroll keyboard behavior, without moving the grid.
    if (detailOpen) return;
    // The grid's search holds the focus on arrival: the arrows (and Enter, with nothing typed) still pick a game.
    const search = event.target instanceof HTMLInputElement && event.target.closest(".ga-nav-grid-search") ? event.target : null;
    const toGrid = search && (["ArrowUp", "ArrowDown"].includes(event.key) || (!search.value && ["ArrowLeft", "ArrowRight", "Enter"].includes(event.key)));
    if (event.altKey || event.ctrlKey || event.metaKey || (!toGrid && event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable=true]"))) return;
    if (toGrid && event.key === "Enter") search.blur();
    if (event.target instanceof HTMLElement && event.target.closest(".ga-decks, .library-section-heading button, .library-section-pages button, .library-catalog-toolbar button, .library-catalog-filter-actions, .ga-big-screen-toggle, .ga-pad-keyboard")) return;
    markActivity();
    const letterIndex = findLibraryLetter(displayGames, event.key, selectedIndex);
    if (letterIndex >= 0) {
      event.preventDefault();
      onSelectGame(letterIndex, false);
      return;
    }
    if (!selectedGame) {
      const key = event.key.toLowerCase();
      if (displayGames.length && ["enter", "arrowleft", "arrowright", "arrowup", "arrowdown"].includes(key)) {
        const gameId = displayGames[0]?.id ?? null;
        setSelectedGameId(gameId);
        event.preventDefault();
      }
      return;
    }
    if (focusZone === "grid" && event.key.toLowerCase() === "enter") {
      event.preventDefault();
      setDetailOpen(true);
      return;
    }
    const context = { actionIndex, actionRefs, setActionIndex, returnToGrid, activateAction };
    const gridContext = { selectedIndex, columns, enterActions, moveGrid };
    const handled = focusZone === "actions" ? handleActionKey(event.key.toLowerCase(), context) : handleGridKey(event.key.toLowerCase(), gridContext);
    if (handled) event.preventDefault();
  };

  // Stable on purpose: every card receives it, and a new function each render defeated the cards' memo,
  // so a selection change re-rendered the whole grid.
  const displayGamesRef = useRef(displayGames);
  displayGamesRef.current = displayGames;
  const onSelectGame = useCallback((index: number, openDetails = true) => {
    const gameId = displayGamesRef.current[index]?.id ?? null;
    // An index outside the list must not clear the selection: that sent the grid back to the first game.
    if (gameId == null) return;
    setSelectedGameId(gameId);
    setFocusZone("grid");
    // Big picture mode never opens the game detail: a game is chosen and played, nothing else.
    if (openDetails && !bigPictureActive()) setDetailOpen(true);
  }, []);

  const dismissCompletion = async (play: boolean) => {
    const entry = completionQueue[0];
    if (!entry || completionHandlingRef.current.has(entry.record.job_id)) return;
    completionHandlingRef.current.add(entry.record.job_id);
    try {
      await acknowledgeDownloadCompletion(entry.record.job_id);
      setCompletionQueue((current) => current.filter((item) => item.record.job_id !== entry.record.job_id));
      if (play) void playGame(entry.game);
    } finally {
      completionHandlingRef.current.delete(entry.record.job_id);
    }
  };

  // A finished download is announced in the single notice: Play, or it closes by itself and counts as "not now".
  const completionJob = currentCompletion?.record.job_id;
  const dismissCompletionRef = useRef(dismissCompletion);
  dismissCompletionRef.current = dismissCompletion;
  useEffect(() => {
    if (!currentCompletion) return;
    let played = false;
    showNotice({
      game: noticeGame(currentCompletion.game), tone: "ok", timer: true,
      title: translate("dlsReady"), text: currentCompletion.game.name.replace(/\s+\+\s*$/, "").trim(),
      actions: [{ label: translate("playNow"), kind: "primary", run: () => { played = true; void dismissCompletionRef.current(true); } }],
      onDismiss: () => { if (!played) void dismissCompletionRef.current(false); },
    });
  }, [completionJob]); // eslint-disable-line react-hooks/exhaustive-deps

  const windowLayoutClass = isWindowMaximized ? "is-maximized" : "";
  const rootClass = `${libraryRoomClass(focusZone, showcaseMode, Boolean(selectedGame))} ${windowLayoutClass}`.trim();
  const pinnedAppIds = useMemo(() => new Set(trackedAppIds), [trackedAppIds]);

  // Opened over a list of games (a collection, the grid, a search): previous and next walk that list, round the ends.
  const detailPosition = selectedGame ? displayGames.findIndex(game => game.id === selectedGame.id) : -1;
  const detailStep = detailPosition >= 0 && displayGames.length > 1 ? {
    position: detailPosition + 1, total: displayGames.length,
    previous: displayGames[(detailPosition - 1 + displayGames.length) % displayGames.length], next: displayGames[(detailPosition + 1) % displayGames.length],
    onPrevious: () => setOwnDetailGame(displayGames[(detailPosition - 1 + displayGames.length) % displayGames.length]),
    onNext: () => setOwnDetailGame(displayGames[(detailPosition + 1) % displayGames.length]),
  } : undefined;
  const detailPanel = selectedGame ? (
    <FeaturePanel
      game={selectedGame}
      showcaseMode={showcaseMode}
      download={detailDownload}
      preference={preferences[selectedGame.id]}
      onPreference={(value) => { rememberTasteGame(selectedGame); onPreference(selectedGame.id, value); }}
      actions={actions}
      focusZone={focusZone}
      actionIndex={actionIndex}
      actionRefs={actionRefs}
      setFocusZone={setFocusZone}
      setActionIndex={setActionIndex}
      onAction={onAction}
      onClose={closeGameDetail}
      closeRef={detailCloseRef}
      moreOpen={Boolean(detailMenu)}
      onOpenGame={setOwnDetailGame}
      step={detailStep}
      onMore={(anchor: DOMRect) => setDetailMenu(current => current ? null : { game: selectedGame, x: anchor.left, y: anchor.bottom + 6, status: selectedAppId ? effectiveDownloads[selectedAppId] : undefined })}
    />
  ) : null;
  // La ficha va al body, por encima del marco. En un render de servidor (los tests) no hay `document`: va en su
  // lugar. Antes esto lo tapaba la bandera del shell, que en los tests daba falso.
  const placeDetailOverlay = (overlay: React.ReactNode) => typeof document === "undefined" ? overlay : createPortal(overlay, document.body);

  // Con otra pantalla encima (Inicio, Niños, Ajustes, Descargas) no se dibuja nada de los juegos: ni la grilla, ni la
  // tienda, ni sus animaciones. Lo que no es navegación sigue acá, porque es de esta sala y no de lo que se ve: las
  // descargas que terminan, el botón del mando y el modo Big Picture. Al irse, la búsqueda se borra.
  if (appScreen !== "games") return null;
  return (
    <section ref={rootRef} className={rootClass} tabIndex={-1} onKeyDown={onKeyDown} onPointerDown={markActivity} aria-label={t("uiBiblioteca")}>
      <BigScreenControls footerTarget={actionsTarget} enabled={bigScreen} onToggle={() => void toggleBigScreen()} onDirection={markActivity} onAccept={gameId => { markActivity(); const game = games.find(item => item.id === gameId); if (game) void playGame(game); }} />
      {bigScreen && confirmGame ? <BigPlayConfirm game={confirmGame} onBack={() => setConfirmGame(null)} onPlay={() => { const game = confirmGame; setConfirmGame(null); void onPlay(game); }} /> : null}
      {/* The empty welcome only covers the very first load: an empty library or search keeps the search bar,
          the catalog/library buttons and the zoom, so going back to the catalog is one click away. */}
      {displayGames.length > 0 || games.length > 0 || catalogQuery.loading || externalDetailGame || !loading ? (
        <>
          {detailOpen && selectedGame ? placeDetailOverlay(<div className={`ga-detail-overlay${detailMorphs ? " is-morph" : ""}${detailClosing ? " is-closing" : ""}${detailMorphing ? " is-morphing" : ""}`} onMouseDown={(event) => { if (event.target === event.currentTarget) closeGameDetail(); }}>
            <OverlayScreenDimmer panelRef={detailDialogRef} />
            <div ref={detailDialogRef} className="ga-detail-dialog" role="dialog" aria-modal="true" aria-label={t("detailsOfAria", { name: selectedGame.name })} tabIndex={-1}>
              {detailPanel}
            </div>
            {detailMenu ? <GameDetailMenu request={detailMenu} onClose={() => setDetailMenu(null)} onInstall={onDownload} onPlay={playGame} onDetails={setInfoGame} onLeave={closeGameDetail} /> : null}
          </div>) : null}
          {infoGame ? <GameInfoCard game={infoGame} onClose={() => setInfoGame(null)} /> : null}
          <RenderProbe id="CatalogPanel"><DownloadCatalogPanel onOpenGame={setOwnDetailGame} isInstalled={isInstalledGame} isInLibrary={isInLibraryGame} toolbarTarget={toolbarTarget} actionsTarget={actionsTarget} games={displayGames} allGames={games} libraryGames={playGames} searchQuery={searchValue} onSearchQueryChange={onSearchQueryChange} searchFilters={searchFilters} onSearchFiltersChange={onSearchFiltersChange} section={catalogCollection} view={libraryView} onViewChange={setLibraryView} catalogSort={catalogSort} onCatalogSortChange={setCatalogSort} libraryOrder={libraryOrder} onLibraryOrderChange={setPlayOrder} favoritesOnly={favoritesOnly} onFavoritesOnlyChange={setPlayFavoritesOnly} libraryLayout={libraryLayout} hasInstalled={playGames.length > 0} readingLibrary={readingLibrary} hasFavorites={hasFavoriteGames} catalogUnavailable={catalogUnavailable} catalogTotal={isCatalog ? catalogCollection.total : undefined} catalogLoading={isCatalog ? (aiMode ? Boolean(aiResult?.busy) : catalogQuery.loading) : undefined} lead={aiMode ? <AiSearchAnswer busy={aiResult?.busy ?? false} reply={aiResult?.answer?.reply ?? ""} count={aiResult?.answer?.picks.length ?? 0} error={aiResult?.error ?? null} idle={aiResult?.idle ?? false} connected={aiSearch.connected} /> : undefined} aiReasons={aiReasons} downloads={effectiveDownloads} selectedIndex={selectedIndex} gridRef={gridRef} pinnedAppIds={pinnedAppIds} preferences={preferences} history={history} onSelect={onSelectGame} onInstall={onDownload} onPlay={playGame} onPreference={onPreference} /></RenderProbe>
        </>
      ) : <EmptyLibraryContent gridRef={gridRef} loading={loading} />}
      {/* Cambiar la colección: la segunda columna de la barra, al lado de la grilla donde se eligen los juegos. */}
      {designing && libraryView !== "catalog" ? <CollectionSettings key={`${designing.id}-${studioPart}`} collection={designing} games={designGames} part={studioPart} /> : null}
      <LibraryHint />
    </section>
  );
}

