import type { AppScreen } from "../appScreen";
import { collectionSectionId, getCollections, type Collection } from "../collections/collections";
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
/** Donde abre la aplicación y a donde vuelve la tecla de inicio: la librería (Seba, 2026-11-26). */
export const HOME_PLACE = "play" as const;

// Smart search and AI suggestions are the player's own AI through the MCP (mcpSuggestions.ts), not OpenRouter: always there.
const AI_SECTIONS: readonly NavSection[] = [
  { id: "smartSearch", label: "navSmartSearch", desc: "navDescSmartSearch", tabs: [] },
  { id: "aiSuggestions", label: "navAiSuggestions", desc: "navDescAiSuggestions", tabs: [{ id: "tasteProfile", label: "navTasteProfile" }] },
];

export const NAVIGATION = [
  {
    id: "play", label: "navModePlay", sections: [
      { id: "all", label: "navPlayGrid", desc: "navDescPlayAll", tabs: [] },
      // «Vistas» se abrió en las dos que hay: los mazos y la colmena (árbol editado por Seba, 2026-11-26).
      { id: "decks", label: "navPlayDecks", desc: "navDescPlayViews", tabs: [] },
      { id: "hive", label: "navPlayHive", desc: "navDescPlayViews", tabs: [] },
      // Crear una colección es otra página de Jugar, la última, y **cada colección creada queda a este mismo
      // nivel**, entre la colmena y ésta (`playSections`): la aplicación siempre está en una página y el menú tiene
      // que coincidir con eso (Seba, 2026-11-27).
      { id: "collections", label: "navPlayNew", desc: "navDescPlayCollections", tabs: [] },
    ],
  },
  {
    id: "explore", label: "navModeExplore", sections: [
      { id: "catalog", label: "navExplore", desc: "navDescExplore", tabs: [] },
      // El orden cuenta la historia (Seba, 2026-12-15): lo nuevo, tus gustos y después lo que la IA hace con ellos.
      { id: "newGames", label: "navNewGames", desc: "navDescNewGames", tabs: [
        { id: "catalog", label: "navInCatalog" },
        { id: "downloadable", label: "navReadyToDownload" },
      ] },
      // El perfil de gustos tiene su pantalla (Seba, 2026-11-30): ya no es una pestaña escondida.
      { id: "tasteProfile", label: "navTasteProfile", desc: "navDescTaste", tabs: [] },
      // OpenRouter apagado (aiFlags.ts): la búsqueda inteligente y las sugerencias de IA vuelven con el interruptor.
      ...AI_SECTIONS,
    ],
  },
  {
    id: "manage", label: "navModeManage", sections: [
      { id: "inventory", label: "navInventory", desc: "navDescManager", tabs: [
        { id: "games", label: "navInventory" },
        { id: "accounts", label: "navAccounts" },
      ] },
      { id: "downloads", label: "navDownloads", desc: "navDescDownloads", tabs: [
        { id: "active", label: "navActive" },
        { id: "queued", label: "navQueued" },
        { id: "completed", label: "navCompleted" },
      ] },
      { id: "space", label: "navSpaceFreeze", desc: "navDescSpace", tabs: [] },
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
      // Control parental es una configuración, no un modo de uso: vive acá, con sus tres pantallas como pestañas
      // (Seba, 2026-11-26, vault/Navegación por tiras.md §3d).
      { id: "parental", label: "navParental", desc: "navDescKidsGames", tabs: [
        { id: "kidsGames", label: "navGames" },
        { id: "kidsTime", label: "navTime" },
        { id: "kidsFilter", label: "navFilter" },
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

/**
 * Una sección del árbol como la dibuja la barra. Casi todas están escritas acá arriba y su nombre es una clave de
 * traducción; las colecciones del jugador no, y por eso llevan el nombre puesto en `text`.
 */
export interface NavSection {
  id: string;
  label: TranslationKey;
  desc: TranslationKey;
  tabs: readonly { id: string; label: TranslationKey }[];
  /** El nombre tal cual, cuando no sale de un texto traducido (una colección). */
  text?: string;
}

/** La página por la que se crea una colección: la última de Jugar. */
export const NEW_COLLECTION_SECTION = "collections";

/**
 * Las secciones de un lugar **con las que no están escritas en el árbol**: las colecciones del jugador son páginas
 * hermanas de la grilla, los mazos y la colmena, y se cuelan antes de «+ colección», que queda siempre al final.
 */
export function placeSections(place: NavigationPlaceId, collections: readonly Collection[] = getCollections()): readonly NavSection[] {
  const base = [...NAVIGATION, ...SECONDARY].find(item => item.id === place)?.sections as readonly NavSection[] | undefined;
  if (!base) return [];
  if (place !== "play") return base;
  const made: NavSection[] = collections.filter(collection => !collection.draft).map(collection => ({
    id: collectionSectionId(collection.id), label: "navPlayCollections", desc: "navDescPlayCollections", tabs: [], text: collection.name,
  }));
  const last = base.filter(item => item.id === NEW_COLLECTION_SECTION);
  return [...base.filter(item => item.id !== NEW_COLLECTION_SECTION), ...made, ...last];
}
/** Un lugar del árbol: un modo con tira, o uno de los secundarios de la botonera. */
export type NavigationPlaceId = NavigationModeId | SecondaryId;

/** Where each section of the tree is today (a section of the games' area or a screen of its own). */
export type LegacyDestination = GameSection | Exclude<AppScreen, "games">;

/**
 * Existing destinations that must keep working while the new presentation is integrated: every section of the tree
 * has one (checked by the type: a missing section or a destination that does not exist does not compile).
 */
export const LEGACY_DESTINATIONS = {
  explore: { catalog: "catalog", newGames: "home", tasteProfile: "home", smartSearch: "home", aiSuggestions: "home" },
  play: { all: "play", decks: "play", hive: "play", collections: "play" },
  manage: { inventory: "manager", downloads: "downloads", space: "manager" },
  gameAccess: { news: "home", support: "home", subscription: "home" },
  settings: { general: "settings", appearance: "settings", parental: "kids", plugins: "settings" },
} as const satisfies { [M in (typeof NAVIGATION)[number] | (typeof SECONDARY)[number] as M["id"]]: Record<M["sections"][number]["id"], LegacyDestination> };
