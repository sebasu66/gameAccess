import type { AppScreen } from "../appScreen";
import type { GameSection } from "../gameArea";
import type { TranslationKey } from "../i18n";

/**
 * Los modos se nombran por lo que el jugador va a hacer (vault/Navegación por tiras.md §3d, Seba 2026-11-21):
 * Explorar, Jugar, Administrar y Control parental. Lo secundario —Game Access y Configuración— salió del árbol y
 * vive en la botonera del marco (§3b), acá abajo en `SECONDARY`.
 *
 * Qué cambió respecto del árbol anterior: Librería se partió en dos (Jugar sube a modo propio; Descargas y el
 * Manager pasan a Administrar), el perfil de gustos quedó en Explorar junto a las sugerencias, y Control parental
 * subió a primer nivel porque es argumento de venta y enterrado no se encontraba.
 */
export const NAVIGATION = [
  {
    id: "explore", label: "navModeExplore", sections: [
      { id: "catalog", label: "navExplore", desc: "navDescExplore", tabs: [] },
      { id: "smartSearch", label: "navSmartSearch", desc: "navDescSmartSearch", tabs: [] },
      { id: "aiSuggestions", label: "navAiSuggestions", desc: "navDescAiSuggestions", tabs: [] },
      { id: "newGames", label: "navNewGames", desc: "navDescNewGames", tabs: [
        { id: "catalog", label: "navInCatalog" },
        { id: "downloadable", label: "navReadyToDownload" },
      ] },
      // El perfil de gustos es la materia prima de las sugerencias: sin guía configurada no significa nada, así que
      // va al lado de ellas y no en la cuenta (Seba, 2026-11-21).
      { id: "tasteProfile", label: "navTasteProfile", desc: "navDescTasteProfile", tabs: [] },
    ],
  },
  {
    id: "play", label: "navModePlay", sections: [
      { id: "all", label: "navPlayAll", desc: "navDescPlayAll", tabs: [] },
      { id: "views", label: "navPlayViews", desc: "navDescPlayViews", tabs: [] },
      // Las colecciones son paquetes de vista (vault/Colecciones.md): una forma de mirar los juegos, no un modo.
      { id: "collections", label: "navPlayCollections", desc: "navDescPlayCollections", tabs: [] },
    ],
  },
  {
    id: "manage", label: "navModeManage", sections: [
      { id: "inventory", label: "navInventory", desc: "navDescManager", tabs: [
        { id: "games", label: "navInventory" },
        { id: "accounts", label: "navAccounts" },
        { id: "freeze", label: "navFreeze" },
      ] },
      { id: "downloads", label: "navDownloads", desc: "navDescDownloads", tabs: [
        { id: "active", label: "navActive" },
        { id: "queued", label: "navQueued" },
        { id: "completed", label: "navCompleted" },
      ] },
      { id: "space", label: "navSpace", desc: "navDescSpace", tabs: [] },
    ],
  },
  {
    id: "parental", label: "navModeParental", sections: [
      { id: "kidsGames", label: "navGames", desc: "navDescKidsGames", tabs: [] },
      { id: "kidsTime", label: "navTime", desc: "navDescKidsTime", tabs: [] },
      { id: "kidsFilter", label: "navFilter", desc: "navDescKidsFilter", tabs: [] },
    ],
  },
] as const satisfies readonly {
  id: string;
  label: TranslationKey;
  sections: readonly { id: string; label: TranslationKey; desc: TranslationKey; tabs: readonly { id: string; label: TranslationKey }[] }[];
}[];

export type NavigationModeId = (typeof NAVIGATION)[number]["id"];

/**
 * Lo secundario: se ve una vez y se sale (§3b). No son modos ni tienen tira; se llega por la botonera de la esquina
 * y, cuando P8 esté, se abren como `GaSmoke`.
 */
export const SECONDARY = [
  {
    id: "gameAccess", label: "navModeGameAccess", sections: [
      { id: "news", label: "navNews", desc: "navDescNews", tabs: [
        { id: "release", label: "navLatestVersion" },
        { id: "announcements", label: "navAnnouncements" },
      ] },
      { id: "support", label: "navSupport", desc: "navDescSupport", tabs: [
        { id: "instructions", label: "navInstructions" },
        { id: "faq", label: "navFaq" },
        { id: "contact", label: "navContactUs" },
      ] },
      { id: "subscription", label: "navSubscription", desc: "navDescSubscription", tabs: [
        { id: "plan", label: "navMyPlan" },
        { id: "account", label: "navMyAccount" },
      ] },
    ],
  },
  {
    id: "settings", label: "navModeSettings", sections: [
      { id: "general", label: "navGeneral", desc: "navDescGeneral", tabs: [
        { id: "games", label: "navGamesDownloads" },
        { id: "steam", label: "navSteam" },
        { id: "ai", label: "navArtificialIntelligence" },
        { id: "mcp", label: "mcpTab" },
        { id: "options", label: "navOptions" },
      ] },
      { id: "appearance", label: "navAppearance", desc: "navDescAppearance", tabs: [
        { id: "style", label: "navStyle" },
      ] },
      { id: "plugins", label: "navPlugins", desc: "navDescPlugins", tabs: [] },
    ],
  },
] as const satisfies readonly {
  id: string;
  label: TranslationKey;
  sections: readonly { id: string; label: TranslationKey; desc: TranslationKey; tabs: readonly { id: string; label: TranslationKey }[] }[];
}[];

export type SecondaryId = (typeof SECONDARY)[number]["id"];
/** Un lugar del árbol: un modo con tira, o uno de los secundarios de la botonera. */
export type NavigationPlaceId = NavigationModeId | SecondaryId;

/** Where each section of the tree is today (a section of the games' area or a screen of its own). */
export type LegacyDestination = GameSection | Exclude<AppScreen, "games">;

/**
 * Existing destinations that must keep working while the new presentation is integrated: every section of the tree
 * has one (checked by the type: a missing section or a destination that does not exist does not compile).
 */
export const LEGACY_DESTINATIONS = {
  explore: { catalog: "catalog", smartSearch: "catalog", aiSuggestions: "home", newGames: "home", tasteProfile: "catalog" },
  play: { all: "play", views: "play", collections: "play" },
  manage: { inventory: "manager", downloads: "downloads", space: "manager" },
  parental: { kidsGames: "kids", kidsTime: "kids", kidsFilter: "kids" },
  gameAccess: { news: "home", support: "home", subscription: "home" },
  settings: { general: "settings", appearance: "settings", plugins: "settings" },
} as const satisfies { [M in (typeof NAVIGATION)[number] | (typeof SECONDARY)[number] as M["id"]]: Record<M["sections"][number]["id"], LegacyDestination> };
