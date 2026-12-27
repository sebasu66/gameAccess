import { AiResults } from "./AiPicks";
import { rememberTasteGame } from "./tasteProfile";
import { useCatalogGenreNames } from "./catalogFilterParams";
import { overviewCoverSizing } from "./overviewSizing";
import { fitCardWidth } from "./gridFit";
import { snapPad } from "./motion/rowSnap";
import "./catalog-dock.css";
import { useCardHover } from "./motion/cardHover";
import { setAmbient } from "./motion/ambient";
import { setCoverCardWidth } from "./coverSize";
import { useI18n } from "./i18n";
import CircularScrollbar from "./CircularScrollbar";
import LibraryFilterDialog from "./LibraryFilterDialog";
import CatalogFilterToolbar, { AiSearchSwitch, FavoritesSwitch, GroupByGenreSwitch, HideOwnedSwitch } from "./CatalogFilterToolbar";
import { createPortal, flushSync } from "react-dom";
import LibrarySectionShelf from "./LibrarySectionShelf";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { dur, gsap, motionOk, useGSAP } from "./motion/gsap";
import { queueTransition, transitionsBusy } from "./motion/transitions";
import type { CSSProperties, MouseEvent as ReactMouseEvent, ReactNode, RefObject } from "react";
import { ArrowUpDown, ArrowUpToLine, FolderInput, LayoutGrid, Loader2, Pencil, Play, Search, Archive, Star, X, HardDrive } from "lucide-react";

import { downloadManager } from "./downloadManager";
import { gameStateManager } from "./GameStateManager";
import { formatBytes, getDownloadStatusLabel } from "./GenericDownloadProgress";
import type { ManagedDownloadStatus } from "./downloadTypes";
import { LIBRARY_ORDERS, type CatalogSort, type LibraryLayout, type LibraryOrder, type LibrarySection, type LibraryView } from "./librarySections";
import { genreConceptIds, genreLabel, offeredGenres } from "./libraryGenres";
import { DEFAULT_LIBRARY_FILTERS, filterLibraryGamesDetailed, getLibrarySearchFacets, hasNoActiveFilters, LIBRARY_FEATURE_OPTIONS, SOFTWARE_GENRES } from "./librarySearch";
import type { LibrarySearchFilters } from "./librarySearch";
import { getCatalogMode } from "./catalogMode";
import DigitalGameContextMenu from "./DigitalGameContextMenu";
import CatalogGameMenu from "./CatalogGameMenu";
import GameLibraryManager from "./library-manager/GameLibraryManager";
import GaContent from "./components/ga/Content";
import ManagerSpace from "./library-manager/ManagerSpace";
import LibraryHive from "./library-hive/LibraryHive";
import { useLibraryEntry, useLibraryFlag } from "./libraryScan";
import GameStorageContextMenu from "./GameStorageContextMenu";
import type { GameStorageContextMenuRequest } from "./GameStorageContextMenu";
import SteamCover from "./SteamCover";
import SteamGlobalSearch from "./SteamGlobalSearch";
import { managerView, playCollection, useNavigationSelection } from "./navigation/navigationSelection";
import { CollectionCoversProvider } from "./collections/collectionCovers";
import { INTRO_PLAY_EVENT, playIntro } from "./collections/intro";
import { gameKey, collectionSectionId, layoutHasGrid, openCollectionEditor, openCollectionStudio, useCollectionEditor, useCollections } from "./collections/collections";
import { withPageTransition } from "./navigation/pageTransition";
import CollectionCreate from "./collections/CollectionCreate";
import CollectionMosaic from "./collections/mosaic/CollectionMosaic";
import CollectionGear from "./collections/CollectionGear";
import { NEW_COLLECTION_SECTION } from "./navigation/navigationTree";
import { selectNavigationSection } from "./navigation/navigationSelection";
import CollectionScene from "./collections/CollectionScene";
import { GaArticle } from "./components/ga/Magazine";
import { pageOf } from "./collections/CollectionPage";
import AccountLibraries from "./AccountLibraries";
import type { DownloadMap } from "./LibraryRoomParts";
import type { CatalogGame } from "./types";
import type { LibraryGame } from "./catalog/DigitalProcessManager";
import { GaButton, GaIconButton } from "./components/ga/Buttons";
import CatalogRefreshButton from "./CatalogRefreshButton";
import { CLOSE_LIBRARY_MANAGER_EVENT, OPEN_LIBRARY_MANAGER_EVENT, setLibraryManagerShown, takePendingManagerOpen } from "./libraryManagerNav";
import { setAppScreen } from "./appScreen";
import CatalogSpotlight from "./CatalogSpotlight";
import { useHideOwned } from "./hideOwned";
import { useBigPicture } from "./bigPicture";
import { prefetchSpotlight } from "./spotlightSlides";
import LibraryBento, { type LibraryPill } from "./LibraryBento";
import LibraryGenreDecks from "./LibraryGenreDecks";
import LibraryGridEditor from "./LibraryGridEditor";
import DiscoverRate from "./DiscoverRate";
import { GaGoldStar } from "./components/ga/GoldStar";
import { GaEditToggle } from "./components/ga/EditToggle";
import { catalogGrid, type LibraryGridPrefs } from "./libraryGridPrefs";
import "./collections/full-view.css";

/** Small play mark in the card footer: the game is installed and ready to launch. */
function InstalledMark() {
  const { t } = useI18n();
  return <span className="ga-card-installed" title={t("uiInstaladoListoParaJugar")} role="img" aria-label={t("uiInstaladoListoParaJugar2")}><Play size={11} fill="currentColor" /></span>;
}

function statusLabel(status: ManagedDownloadStatus | undefined, progress: number) {
  return getDownloadStatusLabel(status, progress);
}

function cardClass(selected: boolean, active: boolean, pinned: boolean) {
  return [
    "library-room-card",
    selected ? "is-selected" : "",
    active ? "is-download-active" : "",
    pinned ? "is-download-pinned" : "",
  ].filter(Boolean).join(" ");
}

/** `anchor`: the card, beside which the catalog's side menu opens. */
type ContextMenuRequest = GameStorageContextMenuRequest & { anchor?: HTMLElement | null };


interface DownloadGameCardProps {
  game: CatalogGame;
  index: number;
  selected: boolean;
  status?: ManagedDownloadStatus;
  pinned: boolean;
  onSelect: (index: number, openDetails?: boolean) => void;
  onContextMenu: (request: ContextMenuRequest) => void;
  favorite: boolean;
  /** Discovery mode: the thumbs that show when the pointer rests on the card (DiscoverRate.tsx). */
  preference?: 1 | -1;
  onRate?: (game: CatalogGame, value: 1 | -1) => void;
  /** The store: a place to discover games, so nothing about the player's library (its source, its size, its errors) shows on the card. */
  discovery?: boolean;
}

/** A compressed game: its icon, what it takes on disk now and, faded, its real size. */
function FrozenSize({ entry }: { entry: LibraryGame }) {
  const { t } = useI18n();
  const stored = formatBytes(entry.frozen_bytes ?? null), original = formatBytes(entry.original_bytes ?? entry.size_bytes ?? null);
  const title = t(entry.frozen === "deep" ? "cardDeepFrozen" : "cardFrozen", { stored, original });
  return <div className={"ga-card-frozen" + (entry.frozen === "deep" ? " is-deep" : "")} title={title} role="img" aria-label={title}>
    <Archive size={12} aria-hidden="true" /><b>{stored}</b><span>{original}</span>
  </div>;
}

const DownloadGameCard = memo(function DownloadGameCard({ game, index, selected, status, pinned, favorite, onSelect, onContextMenu, preference, onRate, discovery }: DownloadGameCardProps) {
  const { t, locale } = useI18n();
  const shellRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLSpanElement>(null);
  const state = gameStateManager.resolve(status);
  const flag = useLibraryFlag(game.app_id ?? undefined);
  const entry = useLibraryEntry(game.app_id ?? undefined);
  const active = state.transferActive;
  // Discovery is for games the player does not have: one in the library (installed, prepared or kept in a folder) is left out.
  const rating = onRate && !(state.installed || state.prepared || entry) ? onRate : undefined;
  const progress = downloadManager.progress(status);
  const label = statusLabel(status, progress);
  const style = { "--download-progress": `${progress}%` } as CSSProperties;
  const accessibilityState = active
    ? t("cardAriaDownloading", { label })
    : state.playButtonReady
      ? t("cardAriaReady")
      : "";
  const favoriteLabel = (favorite ? t("cardAriaFavorite") : "");
  // Raw catalog genres carry duplicates and content labels; show the canonical one.
  const cardGenreId = genreConceptIds(game.genres)[0];
  const cardGenre = cardGenreId ? genreLabel(cardGenreId) : undefined;

  const showContextMenu = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    onSelect(index, false);
    onContextMenu({ game, x: event.clientX, y: event.clientY, status, anchor: event.currentTarget.closest<HTMLElement>(".library-room-card-shell") ?? event.currentTarget });
  };

  return (
    <div ref={shellRef} className="library-room-card-shell">
      <button
        type="button"
        className={cardClass(selected, active, pinned)}
        style={style}
        data-library-game-id={game.id}
        data-install-folder-available={state.canOpenInstallFolder ? "true" : "false"}
        onFocus={() => onSelect(index, false)}
        onClick={() => onSelect(index)}
        onContextMenu={showContextMenu}
        aria-current={selected ? "true" : undefined}
        aria-label={`${t(selected ? "selectedGameAria" : "selectGameAria", { name: game.name })}${cardGenre ? t("cardAriaGenre", { genre: cardGenre }) : ""}${accessibilityState}${favoriteLabel}`}
        tabIndex={-1}
      >
        <span ref={artRef} className="library-room-card-art">
          <span className="library-room-card-cover-base">
        <SteamCover game={game} retain /></span>
          {active && progress > 0 ? <span className="library-room-card-color-fill" aria-hidden="true"><SteamCover game={game} retain /></span> : null}
          {favorite && !rating ? <span className="library-favorite-state" title={t("uiFavorito")} aria-label={t("uiFavorito")}><Star size={13} fill="currentColor" /></span> : null}
          {active ? <span className="library-download-state"><Loader2 className={status?.state === "paused" ? "" : "spin"} size={12} /> {label}</span> : null}
          {cardGenre ? <span className="library-room-card-genre" aria-hidden="true">{cardGenre}</span> : null}
          {state.playButtonReady ? <InstalledMark /> : null}
          {/* The like's star is the card's child: it comes and goes with the card, never before it (Seba, 2026-12-15). */}
          {rating && preference === 1 ? <GaGoldStar className="ga-rate-star" label={t("discoverLiked")} phase={((game.app_id ?? 0) % 9) * 0.6} /> : null}
        </span>
      </button>
      {rating ? <DiscoverRate game={game} preference={preference} onRate={rating} shell={shellRef} art={artRef} /> : null}
      <div className="ga-card-caption"><span>{game.name}</span>{game.release_date?.match(/\d{4}/)?.[0] ? <small>{game.release_date.match(/\d{4}/)![0]}</small> : null}</div>
      {/* Two downloads of one game can be different versions that cannot play online together: show which one this is. */}
      {/* The player's own name for it, or else the version as its download source names it ("SteamRIP · Game v1.2 - Repack"). */}
      {!discovery && entry && (entry.label || entry.source_title) ? <div className="ga-card-source" title={entry.label ? t("cardLabelHint", { name: game.name }) : t("cardSourceHint", { provider: entry.source_provider || t("cardSourceUnknown"), title: entry.source_title ?? "" })}>
        {entry.label || [entry.source_provider, entry.source_title].filter(Boolean).join(" · ")}</div> : null}
      {!discovery && entry?.frozen ? <FrozenSize entry={entry} /> : null}
      {discovery ? null : flag ? <div className="ga-card-flag" title={flag.warning}>⚠ {flag.issues.some(issue => issue.code === "error") ? (locale === "en" ? "Has an error: needs processing" : "Con error: hay que procesarlo") : (locale === "en" ? "Outside the standard: needs processing" : "Fuera de estándar: hay que procesarlo")}</div>
        // A game that was tried here and did not open: the same warning, with the reason in its tooltip.
        : entry?.run_check?.state === "cantRun" ? <div className="ga-card-flag" title={t("bentoCantRun", { why: entry.run_check.detail })}>⚠ {t("cardCantRun")}</div> : null}
    </div>
  );
});

interface DownloadCatalogPanelProps {
  toolbarTarget?: HTMLDivElement | null;
  actionsTarget?: HTMLDivElement | null;
  games: CatalogGame[];
  section?: LibrarySection;
  view?: LibraryView;
  onViewChange?: (view: LibraryView) => void;
  catalogSort?: CatalogSort;
  onCatalogSortChange?: (sort: CatalogSort) => void;
  /** Play's order and favourites filter, from this grid's own bar (they are not submodes; Seba, 2026-11-19). */
  libraryOrder?: LibraryOrder;
  onLibraryOrderChange?: (order: LibraryOrder) => void;
  favoritesOnly?: boolean;
  onFavoritesOnlyChange?: (on: boolean) => void;
  /** How Play draws the list: the grid or the genre decks (another view of the same games, not a submode). */
  libraryLayout?: LibraryLayout;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  /** Shown above the grid instead of the spotlight: the AI's answer to a search in words (AiSearchAnswer). */
  lead?: ReactNode;
  /** With AI search on: the AI's reason for each game shown, in its order. The filters and the sort leave. */
  aiReasons?: Map<number, string>;
  allGames?: CatalogGame[];
  /** La biblioteca entera, sin el filtro del buscador: la colmena se arma con esto (LibraryHive.tsx). */
  libraryGames?: CatalogGame[];
  searchFilters?: LibrarySearchFilters;
  onSearchFiltersChange?: (filters: LibrarySearchFilters) => void;
  hasInstalled?: boolean;
  /** The disk is being read for the first time: Play cannot say yet that nothing is installed. */
  readingLibrary?: boolean;
  hasFavorites?: boolean;
  catalogUnavailable?: boolean;
  catalogTotal?: number;
  catalogLoading?: boolean;
  downloads: DownloadMap;
  selectedIndex: number;
  gridRef: RefObject<HTMLDivElement>;
  /** Opens the detail of a game that is not in the grid (the banner shows the newest games on Steam). */
  onOpenGame?: (game: CatalogGame) => void;
  pinnedAppIds: Set<number>;
  onSelect: (index: number, openDetails?: boolean) => void;
  preferences?: Record<number, 1 | -1>;
  history?: Record<number, number>;
  onPlay?: (game: CatalogGame) => void | Promise<void>;
  onInstall?: (game: CatalogGame) => void | Promise<void>;
  /** Marks or unmarks a favorite (the same toggle as the detail screen's). */
  onPreference?: (gameId: number, value: 1 | -1) => void;
  isInstalled?: (game: CatalogGame) => boolean;
  /** The game is already the player's (in the library or installed): the discovery banner leaves it out. */
  isInLibrary?: (game: CatalogGame) => boolean;
}

type OpenContextMenu = ContextMenuRequest | null;

export default function DownloadCatalogPanel(props: DownloadCatalogPanelProps) {
  const { t } = useI18n();
  const { locale } = useI18n();
  const section = props.section ?? { id: "catalog" as const, title: t("tabCatalog"), games: props.games, total: props.catalogTotal };
  const view = props.view ?? "catalog";
  // Discovery mode: a game the player said no to is not offered again.
  const hideOwned = useHideOwned();
  const offered = view === "catalog" && props.onPreference && !props.aiReasons ? section.games.filter(game => !(hideOwned && props.isInstalled?.(game)) && (props.preferences?.[game.id] !== -1 || props.isInstalled?.(game))) : section.games;
  const displaySection = props.catalogUnavailable && view === "catalog"
    ? { ...section, games: offered, total: props.catalogTotal ?? section.total, emptyMessage: t("catalogUnavailable") }
    : { ...section, games: offered, total: props.catalogTotal ?? section.total };
  const onViewChange = props.onViewChange ?? (() => undefined);
  const catalogSort = props.catalogSort ?? "steam-popularity";
  const onCatalogSortChange = props.onCatalogSortChange ?? (() => undefined);
  const libraryOrder = props.libraryOrder ?? "last-played";
  const favoritesOnly = props.favoritesOnly ?? false;
  const libraryLayout = props.libraryLayout ?? "grid";
  const searchQuery = props.searchQuery ?? "";
  // Nothing is installed (not something hidden by a search or a filter): say so and offer where to get games.
  const libraryEmpty = view === "library" && getCatalogMode() === "digital" && !props.hasInstalled && !displaySection.games.length && !searchQuery.trim();
  const onSearchQueryChange = props.onSearchQueryChange ?? (() => undefined);
  const allGames = props.allGames ?? props.games;
  const searchFilters = props.searchFilters ?? { genres: [], categories: [], features: [] };
  const onSearchFiltersChange = props.onSearchFiltersChange ?? (() => undefined);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const navigationSelection = useNavigationSelection();
  const [infoTarget, setInfoTarget] = useState<HTMLElement | null>(null);
  // The library manager takes the grid's place (one or the other), only in the digital library.
  const bigPicture = useBigPicture();
  const [managerOpen, setManagerOpen] = useState(false);
  const [managerFocus, setManagerFocus] = useState<number | null>(null);
  // "Import" in the empty library: the manager opens with its import already started.
  const [importOnOpen, setImportOnOpen] = useState(false);
  // The manager's scrolling rows; their round scrollbar is the automatic one, on the grid's own edge (AutoScrollbars.tsx).
  const managerScrollRef = useRef<HTMLDivElement>(null);
  const managerViewRef = useRef<HTMLDivElement>(null);
  const showManager = !bigPicture && managerOpen && view === "library" && getCatalogMode() === "digital";
  // Grid and manager swap with a short slide, as one step of the transition queue (motion/transitions.ts): what is
  // shown leaves (up toward the manager, down back to the grid), then the other one comes in from the opposite side.
  // Without motion they swap at once.
  const managerShown = useRef(showManager);
  managerShown.current = showManager;
  // What was last asked for: a second press while the first is still waiting its turn undoes it, not repeats it.
  const managerWanted = useRef(showManager);
  useEffect(() => { if (!transitionsBusy()) managerWanted.current = showManager; }, [showManager]);
  const toggleManager = (open: boolean) => {
    managerWanted.current = open;
    void queueTransition(async () => {
      if (open === managerShown.current) { setManagerOpen(open); return; }
      const grid = props.gridRef.current;
      const leaving = (open ? [grid?.firstElementChild, document.querySelector(".ga-grid-toolbar")] : [managerViewRef.current]).filter((el): el is Element => Boolean(el));
      if (leaving.length) await gsap.timeline().to(leaving, { opacity: 0, y: open ? -16 : 16, duration: dur(.2), ease: "power2.in" });
      flushSync(() => setManagerOpen(open));
      grid?.scrollTo({ top: 0, behavior: "auto" });
      gsap.set(leaving, { clearProps: "opacity,transform" });
      const entering = (open ? [managerViewRef.current] : [grid?.firstElementChild, document.querySelector(".ga-grid-toolbar")]).filter((el): el is Element => Boolean(el));
      if (!entering.length) return;
      await gsap.timeline().fromTo(entering, { opacity: 0, y: open ? 24 : -24 }, { opacity: 1, y: 0, duration: dur(.5), ease: "expo.out", clearProps: "opacity,transform" });
    }, open ? "manager:open" : "manager:close");
  };
  useEffect(() => { if (view !== "library") setManagerOpen(false); }, [view]);
  // A task of the processes panel takes to its game's row in the manager, from any view of the games.
  const pendingManager = useRef(false);
  useEffect(() => {
    const show = (event: Event) => {
      const appId = (event as CustomEvent<{ appId?: number }>).detail?.appId;
      takePendingManagerOpen();
      setAppScreen("games");
      // Set again a moment later, so the same game asked twice still scrolls to its row and opens it.
      if (appId != null) { setManagerFocus(null); window.setTimeout(() => setManagerFocus(appId), 0); }
      if (view === "library") toggleManager(true);
      else { pendingManager.current = true; onViewChange("library"); }
    };
    const hide = () => { if (managerWanted.current) toggleManager(false); };
    window.addEventListener(OPEN_LIBRARY_MANAGER_EVENT, show);
    window.addEventListener(CLOSE_LIBRARY_MANAGER_EVENT, hide);
    return () => { window.removeEventListener(OPEN_LIBRARY_MANAGER_EVENT, show); window.removeEventListener(CLOSE_LIBRARY_MANAGER_EVENT, hide); };
  });
  // The manager was asked for while this panel was not mounted (from Settings, Home…): answer it now.
  useEffect(() => { const asked = takePendingManagerOpen(); if (asked) window.dispatchEvent(new CustomEvent(OPEN_LIBRARY_MANAGER_EVENT, { detail: asked })); }, []);
  useEffect(() => { setLibraryManagerShown(showManager); }, [showManager]);
  useEffect(() => () => setLibraryManagerShown(false), []);
  useEffect(() => { if (view === "library" && pendingManager.current) { pendingManager.current = false; toggleManager(true); } }, [view]);
  // Big picture mode is the grid of ready games only: the library manager closes.
  useEffect(() => { if (bigPicture) setManagerOpen(false); }, [bigPicture]);
  useEffect(() => {
    if (!showManager) return;
    // Esc goes back to the grid, unless one of the manager's own dialogs is open.
    const key = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("[role=dialog], [role=alertdialog]")) { event.preventDefault(); toggleManager(false); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [showManager]);
  useCardHover(props.gridRef);
  // The search dock is part of the central panel: the search field is centred on the panel's content (the grid's
  // column, whatever the view: catalog, library or library manager), not on the window. Measured on the panel, which
  // stays the same element across views, and again whenever the view changes.
  useLayoutEffect(() => {
    const panel = props.gridRef.current?.closest<HTMLElement>(".library-room-catalog") ?? props.gridRef.current;
    if (!panel) return;
    // Layout position (offsets), not the on-screen box: the view change turns the panel in 3D for a moment and a
    // transformed box would put the dock off centre until the next resize.
    const place = () => {
      let left = 0;
      for (let node: HTMLElement | null = panel; node; node = node.offsetParent as HTMLElement | null) left += node.offsetLeft - (node === panel ? 0 : node.scrollLeft);
      const css = getComputedStyle(panel), padLeft = parseFloat(css.paddingLeft) || 0, width = panel.offsetWidth - padLeft - (parseFloat(css.paddingRight) || 0);
      if (width > 0) document.documentElement.style.setProperty("--ga-dock-center", `${Math.round(left + padLeft + width / 2)}px`);
    };
    place();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(panel);
    const room = panel.closest<HTMLElement>(".library-room");
    if (room) observer?.observe(room);
    window.addEventListener("resize", place);
    return () => { observer?.disconnect(); window.removeEventListener("resize", place); };
  }, [props.gridRef, view, showManager]);
  // The wordmark and the top-right buttons line up with the catalog's edges (the row of filters above the grid).
  useEffect(() => {
    const row = document.querySelector<HTMLElement>(".ga-grid-toolbar");
    if (!row) return;
    const root = document.documentElement;
    const place = () => {
      const rect = row.getBoundingClientRect();
      if (!rect.width) return;
      root.style.setProperty("--ga-content-left", `${Math.round(rect.left)}px`);
      root.style.setProperty("--ga-content-right", `${Math.round(window.innerWidth - rect.right)}px`);
    };
    const observer = new ResizeObserver(place);
    observer.observe(row);
    window.addEventListener("resize", place);
    place();
    return () => { observer.disconnect(); window.removeEventListener("resize", place); root.style.removeProperty("--ga-content-left"); root.style.removeProperty("--ga-content-right"); };
  }, []);
  // The catalog banner is prepared right away, so it is complete before the catalog is shown.
  useEffect(() => { void prefetchSpotlight(); }, []);
  // The game selected when the screen opens (or with the keyboard) tints the background like the one under the pointer.
  const selectedGameId = props.games[props.selectedIndex]?.id;
  useEffect(() => {
    if (selectedGameId == null) return;
    // The grid and its covers may still be arriving when the selection is set: try again for a moment.
    let tries = 0, timer = 0;
    const attempt = () => {
      const image = props.gridRef.current?.querySelector<HTMLImageElement>(`[data-library-game-id="${selectedGameId}"] img`);
      if (image?.complete && image.naturalWidth) { setAmbient(image); return; }
      if (++tries < 30) timer = window.setTimeout(attempt, 150);
    };
    attempt();
    return () => window.clearTimeout(timer);
  }, [selectedGameId, props.gridRef]);
  // Play shows only what is installed, compressed ones included (they run as they are): no group filters.
  const libraryPill: LibraryPill = "all";
  const [sectionReset, setSectionReset] = useState(0);
  // Keyed on the list itself: the catalog query is capped at 1000 rows, so a new search often has the same
  // count and first game, and a stale map gave clicked cards no index (the grid jumped, no detail opened).
  const indexes = useMemo(() => new Map(props.games.map((game, index) => [game.id, index])), [props.games]);
  const [contextMenu, setContextMenu] = useState<OpenContextMenu>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === "undefined" ? 1440 : window.innerWidth,
    height: typeof window === "undefined" ? 900 : window.innerHeight,
  }));
  const memoryFacets = useMemo(() => getLibrarySearchFacets(allGames), [allGames.length, allGames[0]?.id]);
  // The catalog offers every genre in the database, not only those of the games loaded in memory.
  const catalogGenreNames = useCatalogGenreNames();
  const facets = useMemo(() => {
    if (view === "installed" || !catalogGenreNames.length) return memoryFacets;
    const softwareIds = new Set(genreConceptIds(SOFTWARE_GENRES));
    return { ...memoryFacets, genres: offeredGenres(catalogGenreNames).filter(id => !softwareIds.has(id)) };
  }, [memoryFacets, catalogGenreNames, view]);
  const favoritesCount = useMemo(() => displaySection.games.filter(game => props.preferences?.[game.id] === 1).length, [displaySection.games, props.preferences]);
  useEffect(() => {
    const updateViewport = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  const pageCollection = bigPicture || view === "catalog" ? null : playCollection(navigationSelection);
  const editingCollection = useCollectionEditor();
  // La distribución de la colección: la grilla sola, o con el panel vertical al costado (CollectionScene.tsx).
  const shownCollection = useCollections().find(item => item.id === pageCollection);
  const availableWidth = Math.max(120, (props.gridRef.current?.clientWidth ?? viewport.width * .92) - 26);
  const fitted = overviewCoverSizing(viewport.width, viewport.height, availableWidth, displaySection.games.length);
  // The pencil of the shop (libraryGridPrefs.ts): the games per row it chose win over what fits by width.
  const catalogPrefs = catalogGrid.use();
  const [editingShopGrid, setEditingShopGrid] = useState(false);
  const shopGridBefore = useRef<LibraryGridPrefs>(catalogPrefs);
  const startShopGridEdit = () => { shopGridBefore.current = catalogPrefs; setEditingShopGrid(true); };
  const cancelShopGridEdit = () => { catalogGrid.set(shopGridBefore.current); setEditingShopGrid(false); };
  // The shop's room for rows, measured when it changes size: the card size then comes out so whole rows fill it.
  const [room, setRoom] = useState<{ width: number; height: number; pad: number; rowGap: number; caption: number } | null>(null);
  useLayoutEffect(() => {
    const scroller = props.gridRef.current;
    if (!scroller) return undefined;
    const measure = () => {
      const grid = scroller.querySelector<HTMLElement>(".library-section-grid");
      const card = grid?.querySelector<HTMLElement>(".library-room-card-shell"), art = card?.querySelector<HTMLElement>(".library-room-card-art");
      if (!grid || !card || !art || !scroller.clientHeight) return;
      const style = getComputedStyle(grid);
      const next = { width: grid.clientWidth - (Number.parseFloat(style.paddingLeft) || 0) - (Number.parseFloat(style.paddingRight) || 0), height: scroller.clientHeight, pad: snapPad(scroller), rowGap: Number.parseFloat(style.rowGap) || 0, caption: card.offsetHeight - art.offsetHeight };
      // A change under two pixels is not a new room: the card width is derived from these numbers, and the caption is measured
      // from the cards it sizes, so on a zoomed window a fraction of a pixel back and forth made the whole grid tremble.
      const close = (a: number, b: number) => Math.abs(a - b) < 2;
      setRoom(now => now && close(now.width, next.width) && close(now.height, next.height) && close(now.pad, next.pad) && close(now.rowGap, next.rowGap) && close(now.caption, next.caption) ? now : next);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(scroller);
    const grid = scroller.querySelector(".library-section-grid");
    if (grid) watch.observe(grid);
    measure();
    return () => watch.disconnect();
  }, [view, displaySection.games.length, props.gridRef]);
  const shopWidth = view === "catalog" && room ? Math.min(room.width, fitCardWidth({ ...room, size: catalogPrefs.size })) : 0;
  const coverGap = fitted.coverGap;
  // Mosaico de una colección: el tamaño que eligió el jugador cambia cuántas portadas entran por fila.
  const gridSize = shownCollection?.layout === "mosaico" ? (shownCollection.grid?.size ?? "m") : "m";
  const colPerRow = gridSize === "m" ? 0 : Math.max(2, Math.round(fitted.coverColumns * (gridSize === "s" ? 1.4 : .7)));
  const coverFloor = colPerRow ? Math.min(availableWidth, (availableWidth - coverGap * (colPerRow - 1)) / colPerRow) : shopWidth || fitted.coverFloor;
  const coverColumns = colPerRow ? Math.min(Math.max(1, displaySection.games.length), colPerRow) : shopWidth ? Math.min(Math.max(1, displaySection.games.length), Math.max(1, Math.floor(((room?.width ?? availableWidth) + coverGap) / (shopWidth + coverGap)))) : fitted.coverColumns;
  setCoverCardWidth(coverFloor);
  // Play orders by its own criteria (last played, A-Z, by genre); the catalog by the catalog's.
  const orderLabels: Record<LibraryOrder, string> = { "last-played": t("navLastPlayed"), name: t("navAlphabetical") };
  const sortOptions: { id: string; label: string }[] = view === "library"
    ? LIBRARY_ORDERS.map(id => ({ id, label: orderLabels[id] }))
    : [
      { id: "release-date", label: t("sortRelease") },
      { id: "steam-popularity", label: t("sortPopularity") },
      { id: "steam-review-score", label: t("sortReviewScore") },
      { id: "name", label: t("sortName") },
    ];
  const chosenSort = view === "library" ? libraryOrder : catalogSort;
  const onSortChange = view === "library"
    ? (id: string) => props.onLibraryOrderChange?.(id as LibraryOrder)
    : (id: string) => onCatalogSortChange(id as CatalogSort);
  const selectedSortLabel = sortOptions.find(option => option.id === chosenSort)?.label ?? t("sortLabel");

  const latestStateRef = useRef({ selectedIndex: props.selectedIndex, indexes, onSelect: props.onSelect });
  useEffect(() => {
    latestStateRef.current = { selectedIndex: props.selectedIndex, indexes, onSelect: props.onSelect };
  });

  useEffect(() => {
    const grid = props.gridRef.current;
    const room = grid?.closest<HTMLElement>(".library-room");
    if (!grid) return;
    let clampRaf = 0;
    const clampSelectionToViewport = () => {
      if (grid.dataset.tweening === "true") return;
      const selected = grid.querySelector<HTMLElement>(".is-selected");
      const gridRect = grid.getBoundingClientRect();
      const allCards = Array.from(grid.querySelectorAll<HTMLButtonElement>(".library-room-card"));
      if (!allCards.length) return;

      const visibleCards = allCards.filter(card => {
        const r = card.getBoundingClientRect();
        return r.bottom > gridRect.top + 20 && r.top < gridRect.bottom - 20;
      });
      if (!visibleCards.length) return;

      let needsClamp = false;
      let offscreenDirection: "above" | "below" = "above";
      let selectedLeft = 0;

      if (!selected) {
        needsClamp = true;
        offscreenDirection = "above";
      } else {
        const selectedRect = selected.getBoundingClientRect();
        selectedLeft = selectedRect.left;
        if (selectedRect.bottom < gridRect.top + 16) {
          needsClamp = true;
          offscreenDirection = "above";
        } else if (selectedRect.top > gridRect.bottom - 16) {
          needsClamp = true;
          offscreenDirection = "below";
        }
      }

      if (!needsClamp) return;

      let targetCards: HTMLButtonElement[];
      if (offscreenDirection === "above") {
        const minTop = Math.min(...visibleCards.map(c => c.getBoundingClientRect().top));
        targetCards = visibleCards.filter(c => Math.abs(c.getBoundingClientRect().top - minTop) < 18);
      } else {
        const maxTop = Math.max(...visibleCards.map(c => c.getBoundingClientRect().top));
        targetCards = visibleCards.filter(c => Math.abs(c.getBoundingClientRect().top - maxTop) < 18);
      }

      let bestCard = targetCards[0];
      let bestDiff = Math.abs(bestCard.getBoundingClientRect().left - selectedLeft);
      for (const card of targetCards) {
        const diff = Math.abs(card.getBoundingClientRect().left - selectedLeft);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestCard = card;
        }
      }

      const gameId = Number(bestCard.dataset.libraryGameId);
      const targetIndex = latestStateRef.current.indexes.get(gameId);
      if (targetIndex !== undefined && targetIndex !== latestStateRef.current.selectedIndex) {
        grid.dataset.scrollClamping = "true";
        latestStateRef.current.onSelect(targetIndex, false);
      }
    };

    const updateVisibility = () => {
      setShowBackToTop(grid.scrollTop > 320 || (room?.scrollTop ?? 0) > 320 || window.scrollY > 320);
      if (clampRaf) cancelAnimationFrame(clampRaf);
      clampRaf = requestAnimationFrame(clampSelectionToViewport);
    };
    grid.addEventListener("scroll", updateVisibility, { passive: true });
    room?.addEventListener("scroll", updateVisibility, { passive: true });
    window.addEventListener("scroll", updateVisibility, { passive: true, capture: true });
    updateVisibility();
    return () => {
      if (clampRaf) cancelAnimationFrame(clampRaf);
      grid.removeEventListener("scroll", updateVisibility);
      room?.removeEventListener("scroll", updateVisibility);
      window.removeEventListener("scroll", updateVisibility, true);
    };
  }, [props.gridRef]);

  const returnToTop = () => {
    props.gridRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    props.gridRef.current?.closest<HTMLElement>(".library-room")?.scrollTo({ top: 0, behavior: "smooth" });
    window.scrollTo({ top: 0, behavior: "smooth" });
    props.onSelect(0, false);
  };


  useEffect(() => {
    if (!contextMenu) return;
    const close = (event?: Event) => {
      if (event?.target instanceof Element && event.target.closest(".ga-digital-menu-root, .ga-side-menu")) return;
      setContextMenu(null);
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("blur", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("blur", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", keydown);
    };
  }, [contextMenu]);


  // In the new shell the one game search sits with the filters and sort, under the banner (§4.3, Seba 2026-11-11).
  // Manager › Accounts (the new shell's tab): the account libraries instead of the games list.
  // The decks view of Play draws one deck per genre in place of the bento (LibraryGenreDecks.tsx); the grid's own
  // view control chooses it (Seba, 2026-11-19), not a submode of the navigation tree.
  const genreDecks = !bigPicture && view !== "catalog" && libraryLayout === "decks";
  // La colmena es otra forma de ver la biblioteca: el panal por géneros (library-hive/LibraryHive.tsx).
  const hive = !bigPicture && view !== "catalog" && libraryLayout === "colmena";
  const managerTab = managerView(navigationSelection);
  // «Cuentas» no es una pestaña: se abre encima del administrador, con su botón o desde un enlace (Configuración › Steam).
  const [accountsOpen, setAccountsOpen] = useState(false);
  useEffect(() => { if (managerTab === "accounts") setAccountsOpen(true); }, [managerTab]);
  // En la página de una colección, el lápiz abre la segunda columna de la barra para cambiarla (Seba, 2026-11-27).
  /**
   * La colección que se está mirando, **solo si la pantalla es la de Jugar**: el árbol recuerda en qué página de
   * Jugar quedaste, así que sin esta condición el panel del personaje y su distribución se colaban en Explorar
   * (Seba, 2026-11-27). La página de una colección es un lugar aparte y no toca ninguna otra parte.
   */
  const scene = shownCollection?.panel === true;
  // El mosaico con partes (banner, columnas): dibujadas alrededor de la grilla, que sigue siendo la de la biblioteca.
  const mosaicParts = shownCollection?.layout === "mosaico" && shownCollection.mosaic ? shownCollection.mosaic : undefined;
  // La entrada de la colección (collections/intro.ts): corre al abrir la página y cuando el editor pide verla de nuevo.
  const introSteps = mosaicParts?.intro;
  const introId = shownCollection?.id;
  const introLatest = useRef(introSteps);
  introLatest.current = introSteps;
  const gridElement = props.gridRef;
  const runIntro = useCallback(() => { const steps = introLatest.current; if (steps?.length) playIntro(document, steps, gridElement.current); }, [gridElement]);
  useLayoutEffect(() => { runIntro(); }, [introId, runIntro]);
  useEffect(() => { window.addEventListener(INTRO_PLAY_EVENT, runIntro); return () => window.removeEventListener(INTRO_PLAY_EVENT, runIntro); }, [runIntro]);
  // La primera distribución traída de las maquetas: las barras diagonales (CollectionRace.tsx). Las otras cuatro
  // todavía se dibujan como el mosaico.
  // The layout's own page (collections/CollectionPage.tsx), when the collection has one: the same way for every layout.
  const layoutPage = shownCollection && pageOf(shownCollection).draws(shownCollection) ? pageOf(shownCollection) : null;
  const isOwned = useMemo(() => {
    if (!props.libraryGames) return undefined;
    const have = new Set(props.libraryGames.map(gameKey));
    return (game: CatalogGame) => have.has(gameKey(game));
  }, [props.libraryGames]);
  // El buscador de una colección va plegado: una lupa, y el campo si la tocás.
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => setSearchOpen(false), [pageCollection]);
  // La clave por lista descarta también lo que se estaba escribiendo y todavía no se había aplicado.
  const gridSearch = <div className="ga-nav-grid-search"><SteamGlobalSearch key={`${view}:${pageCollection ?? navigationSelection.play}`} live autoFocus query={searchQuery} setQuery={onSearchQueryChange} /></div>;
  const toolbar = (
      <>
      
      <div className="library-catalog-toolbar library-catalog-controls">
        <div className="ga-search-dock">
          {gridSearch ? null : <SteamGlobalSearch query={searchQuery} setQuery={onSearchQueryChange} />}
        </div>
        {/* Catalog and Library are areas of the frame now (AreaTabs.tsx, gameArea.ts): no switch here. */}
      </div>
      </>
  );
  const filters = <CatalogFilterToolbar
    discovery={view === "catalog"}
    games={props.games}
    query={searchQuery}
    filters={searchFilters}
    sortOptions={sortOptions}
    selectedSortLabel={selectedSortLabel}
    catalogSort={chosenSort}
    onSortChange={onSortChange}
    onFiltersChange={onSearchFiltersChange}
    onOpenFilters={() => setFiltersOpen(true)}
    trailing={view === "catalog" ? <HideOwnedSwitch /> : view === "library" ? <><FavoritesSwitch on={favoritesOnly} onChange={on => props.onFavoritesOnlyChange?.(on)} />{genreDecks || hive || bigPicture ? null : <><span className="ga-footer-divider" aria-hidden="true" /><GroupByGenreSwitch /></>}</> : null}
  />;
  const aiReasons = view === "catalog" ? props.aiReasons : undefined;
  const rateRef = useRef(props.onPreference);
  rateRef.current = props.onPreference;
  const rate = useCallback((game: CatalogGame, value: 1 | -1) => { rememberTasteGame(game); rateRef.current?.(game.id, value); }, []);
  const gameCard = (game: CatalogGame) => <DownloadGameCard key={game.id} preference={props.preferences?.[game.id]} onRate={view === "catalog" && props.onPreference ? rate : undefined} discovery={view === "catalog"} game={game} index={indexes.get(game.id)!} selected={game.id === props.games[props.selectedIndex]?.id} status={(game.app_id ? props.downloads[game.app_id] : undefined) ?? props.downloads[game.id]} pinned={Boolean(game.app_id && props.pinnedAppIds.has(game.app_id))} favorite={props.preferences?.[game.id] === 1} onSelect={props.onSelect} onContextMenu={setContextMenu} />;
  const backToTop = showBackToTop ? <button type="button" className="library-back-to-top" onClick={returnToTop} aria-label={t("uiVolverArriba")} title={t("uiVolverArriba")}><ArrowUpToLine size={17} /><span>{t("uiVolverArriba")}</span></button> : null;

  // «+ Colección»: la página para armar una nueva, en dos pasos (collections/CollectionCreate.tsx).
  if (!bigPicture && view !== "catalog" && navigationSelection.play === NEW_COLLECTION_SECTION) {
    return <section className="library-room-catalog" data-col-layout="create">
      <CollectionCreate games={props.libraryGames ?? displaySection.games}
        onCreated={made => withPageTransition(() => { selectNavigationSection("play", collectionSectionId(made.id)); })} />
    </section>;
  }

  return (
    <CollectionCoversProvider collection={pageCollection ? shownCollection : null}><section className="library-room-catalog" data-col-panel={scene ? "on" : undefined} data-col-layout={shownCollection?.layout}
      style={mosaicParts ? { "--ga-mosaic-banner-size": mosaicParts.banner.size, "--ga-mosaic-left-size": mosaicParts.left.size, "--ga-mosaic-right-size": mosaicParts.right.size } as React.CSSProperties : undefined}
      data-col-mosaic={mosaicParts ? "on" : undefined} data-col-banner={mosaicParts?.banner.on ? "on" : undefined} data-col-left={mosaicParts?.left.on ? "on" : undefined} data-col-right={mosaicParts?.right.on ? "on" : undefined}>
      {mosaicParts && shownCollection ? <div className="ga-mosaic-frame">
        <CollectionMosaic id={shownCollection.id} mosaic={mosaicParts} onGear={editingCollection === shownCollection.id ? part => openCollectionStudio(shownCollection.id, part) : undefined} />
      </div> : null}
      {scene && shownCollection ? <CollectionScene collection={shownCollection} /> : null}
      {filtersOpen ? <LibraryFilterDialog games={view === "installed" ? allGames.filter(game => { const status = game.app_id ? props.downloads[game.app_id] : undefined; const state = gameStateManager.resolve(status); return state.installed || state.prepared || props.preferences?.[game.id] === 1; }) : allGames} countFromCatalog={view !== "installed"} query={searchQuery} filters={searchFilters} genres={facets.genres} onApply={next => { onSearchFiltersChange(next); setFiltersOpen(false); setSectionReset(value => value + 1); props.gridRef.current?.scrollTo({ top: 0, behavior: "auto" }); }} /> : null}
      {props.toolbarTarget ? createPortal(toolbar, props.toolbarTarget) : toolbar}
      {props.lead ?? null}
      {view === "catalog" && !props.lead ? <CatalogSpotlight exclude={props.isInLibrary ?? props.isInstalled ?? (() => false)} onOpen={game => { const index = indexes.get(game.id); if (index !== undefined) props.onSelect(index, true); else props.onOpenGame?.(game); }} /> : null}
      {/* Filters and sort sit above the grid, where people look for them. */}
      {/* El Manager no lleva buscador: cada columna de su grilla tiene su propio filtro (Seba, 2026-11-19). */}
      {/* En una colección la página es del jugador: no se le encima la barra de siempre (Seba, 2026-11-27). Queda
          la lupa, chiquita, y el campo aparece solo si la tocás. */}
      {showManager ? null : pageCollection ? <div className="ga-grid-toolbar is-collection">
        <div className="ga-col-search">
          <GaIconButton icon={<Search size={16} />} label={t("colSearchToggle")} pressed={searchOpen} onClick={() => setSearchOpen(open => !open)} />
          {searchOpen ? gridSearch : null}
          {shownCollection ? <><CollectionGear collection={shownCollection} part="games" />{layoutHasGrid(shownCollection.layout) ? <CollectionGear collection={shownCollection} part="grid" /> : null}<CollectionGear collection={shownCollection} part="general" /></> : null}
        </div>
        <span className="ga-strip-info" ref={setInfoTarget} />
      </div> : <div className="ga-grid-toolbar">{gridSearch}{aiReasons ? <div className="library-catalog-filter-actions"><AiSearchSwitch /></div> : filters}{aiReasons ? null : view === "catalog" ? <CatalogRefreshButton /> : null}<span className="ga-strip-info" ref={setInfoTarget} /></div>}
      {/* El Manager no es una grilla de juegos: va en el contenedor de contenido de toda la aplicación (GaContent). */}
      {showManager ? <GaContent className="ga-manager-content">
        <div className="ga-scroll-frame">
          <div ref={managerViewRef} className="ga-manager-view">
            <header className="ga-desk-head"><div><span className="ga-desk-eyebrow">{t("deskLibraryEyebrow")}</span><h2>{t(managerTab === "space" ? "navSpace" : "libraryManagerButton")}</h2></div></header>
            {managerTab === "space" ? <ManagerSpace /> : <><GameLibraryManager embedded onAccounts={() => setAccountsOpen(true)} startImport={importOnOpen} onImportStarted={() => setImportOnOpen(false)} focusAppId={managerFocus} query={searchQuery} scrollRef={managerScrollRef} onClose={() => toggleManager(false)} catalog={props.allGames} onInstall={props.onInstall} onPlay={props.onPlay} />
              {accountsOpen ? <GaArticle title={t("navAccounts")} onClose={() => setAccountsOpen(false)}><AccountLibraries /></GaArticle> : null}</>}
          </div>
        </div>
      </GaContent> : null}
      {/* La grilla queda montada, escondida, mientras está el Manager: quienes la siguen no pierden su referencia. */}
      <div className="ga-scroll-frame" hidden={showManager}>
      <div ref={props.gridRef} className="library-room-grid library-section-scroll" data-cover-columns={coverColumns} style={{ "--ga-cover-floor": `${coverFloor}px`, "--ga-cover-columns": coverColumns, "--ga-cover-gap": `${coverGap}px` } as CSSProperties}>
        {showManager ? null : libraryEmpty && props.readingLibrary ? <p className="ga-bento-empty" role="status">{t("libraryReading")}</p> : libraryEmpty ? <section className="ga-library-empty ga-stack" aria-labelledby="ga-library-empty-title">
          <h2 id="ga-library-empty-title" className="ga-heading">{t("libraryEmptyTitle")}</h2>
          <p>{t("libraryEmptyText")}</p>
          <div className="ga-actions">
            <GaButton variant="primary" icon={<FolderInput size={16} aria-hidden="true" />} onClick={() => { setImportOnOpen(true); toggleManager(true); }}>{t("libraryEmptyImport")}</GaButton>
            <GaButton icon={<HardDrive size={16} aria-hidden="true" />} onClick={() => toggleManager(true)}>{t("libraryManagerButton")}</GaButton>
            <GaButton icon={<LayoutGrid size={16} aria-hidden="true" />} onClick={() => onViewChange("catalog")}>{t("tabCatalog")}</GaButton>
          </div>
        </section> : layoutPage ? layoutPage.render({ collection: shownCollection!, games: shownCollection!.layout === "rocola" && !shownCollection!.games.length && !shownCollection!.genre ? props.libraryGames ?? displaySection.games : displaySection.games, onPlay: props.onPlay, onDetails: game => props.onOpenGame?.(game), isOwned }) : hive ? <LibraryHive games={props.libraryGames ?? displaySection.games} query={searchQuery} history={props.history} onPlay={props.onPlay} onSelect={game => { const index = indexes.get(game.id); if (index !== undefined) props.onSelect(index, true); else props.onOpenGame?.(game); }} /> : view !== "catalog" && genreDecks ? <LibraryGenreDecks games={displaySection.games} indexes={indexes} onSelect={props.onSelect} /> : view !== "catalog" ? <LibraryBento infoTarget={infoTarget} curated={pageCollection !== null} games={displaySection.games} downloads={props.downloads} preferences={props.preferences} pill={libraryPill} indexes={indexes} selectedId={props.games[props.selectedIndex]?.id} onSelect={props.onSelect} onContextMenu={setContextMenu} onPlay={props.onPlay} onInstall={props.onInstall} onManage={game => { setManagerFocus(game.app_id ?? game.id); toggleManager(true); }} /> : aiReasons ? <AiResults games={displaySection.games} reasons={aiReasons} menuGameId={contextMenu?.game.id} renderCard={gameCard} /> : <LibrarySectionShelf reveal={{ effect: catalogPrefs.effect, speed: catalogPrefs.speed }} section={displaySection} selectedId={props.games[props.selectedIndex]?.id} reset={sectionReset} scrollRoot={props.gridRef} renderGame={gameCard} />}
      </div>
      {typeof window !== "undefined" && !showManager ? <CircularScrollbar key="grid" targetRef={props.gridRef} label={t("uiDesplazarJuegos")} /> : null}
      </div>
      {shownCollection && !showManager ? <GaEditToggle editing={editingCollection === shownCollection.id} hint={t("colEditOn")} onToggle={() => {
        // The pencil opens the collection's settings at once (name, home page, delete): the gears around the page stay for each part.
        const closing = editingCollection === shownCollection.id;
        openCollectionEditor(closing ? null : shownCollection.id);
        openCollectionStudio(closing ? null : shownCollection.id, "general");
      }} /> : null}
      {view === "catalog" && !showManager && !aiReasons ? <GaEditToggle editing={editingShopGrid} hint={t("gridEdit")} onToggle={() => (editingShopGrid ? cancelShopGridEdit() : startShopGridEdit())} /> : null}
      {editingShopGrid && view === "catalog" && !showManager && !aiReasons ? <LibraryGridEditor sizes store={catalogGrid} groups={false} autoColumns={fitted.coverColumns} onSave={() => setEditingShopGrid(false)} onCancel={cancelShopGridEdit} /> : null}
      {props.actionsTarget && backToTop ? createPortal(backToTop, props.actionsTarget) : null}
      {/* A catalog card: the same glass side menu as the library, with only the catalog's actions. */}
      {contextMenu && view === "catalog" && contextMenu.anchor ? (
        <CatalogGameMenu key={contextMenu.game.id} game={contextMenu.game} anchor={contextMenu.anchor} status={contextMenu.status} favorite={props.preferences?.[contextMenu.game.id] === 1}
          onInstall={props.onInstall} onFavorite={props.onPreference ? game => { rememberTasteGame(game); props.onPreference!(game.id, 1); } : undefined} onClose={() => setContextMenu(null)} />
      ) : contextMenu ? (
        !((contextMenu.game as any).use_game_access === true || (contextMenu.game as any).is_game_access === true) ? (
          <DigitalGameContextMenu request={contextMenu} onClose={() => setContextMenu(null)} onInstall={props.onInstall} onPlay={props.onPlay} />
        ) : (
          <GameStorageContextMenu request={contextMenu} onClose={() => setContextMenu(null)} onInstall={props.onInstall} onPlay={props.onPlay} />
        )
      ) : null}
    </section></CollectionCoversProvider>
  );
}
