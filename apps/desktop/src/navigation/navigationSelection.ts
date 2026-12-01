import { useSyncExternalStore } from "react";
import type { AppScreen } from "../appScreen";
import type { GameArea, GameSection } from "../gameArea";
import { NAVIGATION, SECONDARY, placeSections, type NavigationModeId, type NavigationPlaceId } from "./navigationTree";
import { collectionOfSection } from "../collections/collections";

/**
 * The section chosen in each mode of the new shell (RN2), and which mode the Home screen hosts: Game Access (news,
 * guide, account, subscription, help) or the Catalog sections that still live there (AI suggestions, new games).
 */
type Selection = Record<NavigationPlaceId, string> & { homeMode: HomeMode; tabs: Readonly<Record<string, string>> };
/** Los dos árboles juntos: los modos con tira y lo secundario de la botonera. */
const PLACES = [...NAVIGATION, ...SECONDARY] as readonly { id: NavigationPlaceId; sections: readonly { id: string; tabs: readonly { id: string }[] }[] }[];
export type HomeMode = "gameAccess" | "explore";

/** Catalog sections drawn by the Home screen until they get screens of their own (AiPicks, NewsPanel). */
export const CATALOG_ON_HOME = ["aiSuggestions", "tasteProfile", "newGames"] as const;
const onHome = (section: string) => (CATALOG_ON_HOME as readonly string[]).includes(section);

const initial = (): Selection => ({ ...(Object.fromEntries(PLACES.map(place => [place.id, place.sections[0].id])) as Record<NavigationPlaceId, string>), homeMode: "gameAccess", tabs: {} });
let selection: Selection = initial();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const getNavigationSelection = () => selection;
export const useNavigationSelection = () => useSyncExternalStore(subscribe, getNavigationSelection, getNavigationSelection);

/** Chooses a section of a mode; a section shown on Home also makes Home host its mode. False if the mode has no such section. */
export function selectNavigationSection(mode: NavigationPlaceId, section: string): boolean {
  // `placeSections` y no el árbol pelado: las colecciones del jugador son secciones de Jugar aunque no estén
  // escritas ahí (navigationTree.ts, Seba 2026-11-27).
  if (!placeSections(mode).some(item => item.id === section)) return false;
  const homeMode: HomeMode = mode === "gameAccess" ? "gameAccess" : mode === "explore" && onHome(section) ? "explore" : selection.homeMode;
  if (selection[mode] === section && selection.homeMode === homeMode) return true;
  selection = { ...selection, [mode]: section, homeMode };
  listeners.forEach(listener => listener());
  return true;
}

/**
 * The submode tabs (§2) that already have something to show. The others are drawn but cannot be chosen yet: their
 * screens do not have that part (Manager's Freeze, the three parts of Parental controls and Catalog's new games
 * still have one screen for everything). Play is not here: its order and its favourites are controls of the grid.
 */
export const READY_TABS: Readonly<Record<string, readonly string[]>> = {
  newGames: ["downloadable"],
  downloads: ["active", "queued", "completed"],
  inventory: ["games", "accounts"],
  news: ["release", "announcements"],
  support: ["instructions", "faq", "contact"],
  subscription: ["plan", "account"],
  general: ["games", "steam", "ai", "mcp", "options"],
  // "details" (the old mode bar and sections panel) is hidden with Styles 2–4 (Seba 2026-11-16).
  appearance: ["style"],
};
export const tabReady = (section: string, tab: string) => READY_TABS[section]?.includes(tab) ?? false;

/** The tab a section shows: the one chosen if it can be shown, otherwise its first that can. */
export function sectionTab(section: string, chosen: Readonly<Record<string, string>> = selection.tabs): string | undefined {
  const tab = chosen[section];
  return tab && tabReady(section, tab) ? tab : READY_TABS[section]?.[0];
}

/** Chooses a submode tab of a section. False if the section has no such tab or it cannot be shown yet. */
export function selectNavigationTab(mode: NavigationPlaceId, section: string, tab: string): boolean {
  const found = PLACES.find(item => item.id === mode)?.sections.find(item => item.id === section);
  if (!found || !found.tabs.some(item => item.id === tab) || !tabReady(section, tab)) return false;
  if (selection.tabs[section] === tab) return true;
  selection = { ...selection, tabs: { ...selection.tabs, [section]: tab } };
  listeners.forEach(listener => listener());
  return true;
}

/** The tab one section shows, kept up to date. */
export const useSectionTab = (section: string) => sectionTab(section, useNavigationSelection().tabs);

/**
 * Qué dibuja la pantalla del Manager. En el árbol por verbos, Espacio es una sección hermana de Inventario dentro de
 * Administrar (navigationTree.ts §3d), pero una sola pantalla dibuja las tres cosas, así que acá se traduce. Antes
 * esto leía la pestaña de una sección llamada «manager», que con el árbol nuevo ya no existe: por eso Espacio abría
 * el Manager y se quedaba en el inventario (Seba, 2026-11-22).
 */
/**
 * Qué vista de la biblioteca corresponde: **la manda el árbol**, no la pantalla. Las vistas de Jugar —la grilla,
 * los mazos y la colmena— son páginas hermanas, cada una con su lugar en el menú, porque la aplicación siempre
 * está en una página y el menú tiene que coincidir con eso (Seba, 2026-11-27).
 */
export type PlayLayout = "grid" | "decks" | "colmena";
const PLAY_LAYOUT: Readonly<Record<string, PlayLayout>> = { all: "grid", decks: "decks", hive: "colmena" };
/** Una colección se mira en la grilla: lo que cambia es qué juegos entran, no cómo se dibujan. */
export const playLayout = (chosen: Selection = selection): PlayLayout => PLAY_LAYOUT[chosen.play] ?? "grid";
/** La colección que se está mirando, si la página de Jugar es una de ellas. */
export const playCollection = (chosen: Selection = selection): string | null => collectionOfSection(chosen.play);
/** La sección que corresponde a una vista, para cuando se elige desde la barra de la grilla. */
export const playSectionOf = (layout: PlayLayout): string =>
  (Object.keys(PLAY_LAYOUT) as string[]).find(id => PLAY_LAYOUT[id] === layout) ?? "all";

export type ManagerView = "games" | "accounts" | "space";
export function managerView(chosen: Selection = selection): ManagerView {
  if (chosen.manage === "space") return "space";
  return sectionTab("inventory", chosen.tabs) === "accounts" ? "accounts" : "games";
}

/** Back to the first section of every mode (tests). */
export function resetNavigationSelection(): void {
  selection = initial();
  listeners.forEach(listener => listener());
}

/**
 * Dónde está parado el jugador: Home es Game Access o las secciones de Explorar que todavía dibuja, la pantalla de
 * los chicos es Control parental, Configuración es secundaria, y en los juegos manda el área y su sección: Jugar es
 * un modo y las Descargas y el Manager son Administrar (vault/Navegación por tiras.md §3d).
 */
export function shellMode(screen: AppScreen, area: GameArea | undefined, homeMode: HomeMode, section?: GameSection): NavigationPlaceId {
  if (screen === "home") return homeMode;
  if (screen === "kids") return "settings";
  if (screen === "settings") return "settings";
  if (screen === "downloads") return "manage";
  if (area === "library") return section === "downloads" || section === "manager" ? "manage" : "play";
  return "explore";
}

/** Where a news item opens: new downloads or games Steam made free in Catalog › New games, any other in Game Access › News. */
export const newsDestination = (id: string): { mode: NavigationPlaceId; section: string } =>
  id.startsWith("downloads-") || id.startsWith("steam-free-") ? { mode: "explore", section: "newGames" } : { mode: "gameAccess", section: "news" };

/** The tabs of the settings screen each Settings section shows (vault/Navegación por tiras.md §3b). */
export function settingsTabIds(section: string): string[] {
  if (section === "general") return ["games", "steam", "ai", "mcp", "options"];
  if (section === "appearance") return ["style"]; // "details" hidden with Styles 2–4 (Seba 2026-11-16)
  if (section === "plugins") return ["plugins"];
  return [];
}

/**
 * The other sections, in the order the panel lists them (§4.2): the chosen one leaves the list for the title, and the
 * one that was the title comes back in the place the chosen one left. Without a usable earlier order, the tree's.
 */
export function sectionListOrder(all: readonly string[], selected: string, previous?: readonly string[]): string[] {
  const rest = all.filter(id => id !== selected);
  if (!previous || previous.length !== rest.length || !previous.every(id => all.includes(id))) return rest;
  if (!previous.includes(selected)) return [...previous];
  const back = all.find(id => id !== selected && !previous.includes(id))!;
  return previous.map(id => id === selected ? back : id);
}
