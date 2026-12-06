/**
 * Browser preview for interface work (`?uiDemo=1`, dev builds only). Without Tauri the catalog database and the
 * launcher are not there and the screens stay empty; in this mode the catalog query, the library scan and the
 * folder snapshot answer with sample data, so the catalog, the library and the panels can be seen and tested.
 * Never active in a release build.
 */
import type { CatalogGame } from "../types";
import type { CatalogQueryParams, CatalogQueryResult } from "../catalogCache";
import { demoGames } from "../library-manager/demoData";

export const uiDemo = () => import.meta.env.DEV && typeof window !== "undefined" && new URLSearchParams(window.location.search).has("uiDemo");

/** Sample screenshots for the game's detail in the preview (no Steam data there): plain coloured frames. */
const shotFrame = (hue: number) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="hsl(${hue} 35% 30%)"/><circle cx="11" cy="3" r="2" fill="hsl(${hue} 50% 55%)"/></svg>`)}`;
export const demoShots = [20, 60, 140, 200, 260, 310, 350].map(shotFrame);

const art = (id: number, kind: string) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/${kind}`;
const daysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
const sample: Array<[number, string, string[], number, number]> = [
  // app id, name, genres, review score, release (days ago)
  [1245620, "ELDEN RING", ["Acción", "RPG"], 93, 1300], [1091500, "Cyberpunk 2077", ["Acción", "RPG"], 86, 2100],
  [1086940, "Baldur's Gate 3", ["RPG", "Aventura"], 96, 800], [2215430, "Ghost of Tsushima", ["Acción", "Aventura"], 94, 560],
  [1174180, "Red Dead Redemption 2", ["Acción", "Aventura"], 90, 2300], [1145360, "Hades", ["Acción", "Indie"], 98, 1700],
  [870780, "Control", ["Acción", "Aventura"], 88, 2000], [632470, "Disco Elysium", ["RPG", "Indie"], 92, 1500],
  [1850570, "DEATH STRANDING", ["Aventura"], 89, 1200], [367520, "Hollow Knight", ["Aventura", "Indie"], 97, 3000],
  [275850, "No Man's Sky", ["Aventura"], 84, 3]  , [814380, "Sekiro: Shadows Die Twice", ["Acción"], 95, 2500],
  [553850, "HELLDIVERS 2", ["Acción", "Shooter"], 81, 620], [2420110, "Horizon Forbidden West", ["Acción", "Aventura"], 88, 2],
  [292030, "The Witcher 3", ["RPG", "Aventura"], 96, 3500], [782330, "DOOM Eternal", ["Acción", "Shooter"], 90, 2000],
  [1903340, "Clair Obscur: Expedition 33", ["RPG"], 95, 1], [413150, "Stardew Valley", ["Indie"], 98, 3200],
  [39210, "FINAL FANTASY XIV Online", ["RPG"], 87, 4000], [620, "Portal 2", ["Puzzle"], 98, 5000],
  [284160, "BeamNG.drive", ["Simulación"], 96, 900], [881100, "Noita", ["Indie"], 93, 1800],
  // Un catálogo que pese (Seba, 2026-11-28): con veintidós juegos ninguna pantalla se mide de verdad. Son juegos
  // reales, con su app id de Steam, así que las tapas y los fondos se descargan igual que en la aplicación. El
  // reparto por género es a propósito disparejo —Acción pasa de veinticinco y Deportes tiene dos—, que es lo que
  // hay que ver en los mazos, en la colmena y en la grilla: el mazo gordo al lado del flaco.
  [271590, "Grand Theft Auto V", ["Acción", "Aventura"], 86, 4100], [374320, "DARK SOULS III", ["Acción", "RPG"], 94, 3400],
  [582010, "Monster Hunter: World", ["Acción", "RPG"], 87, 2900], [601150, "Devil May Cry 5", ["Acción"], 96, 2700],
  [1627720, "Lies of P", ["Acción", "RPG"], 93, 790], [2050650, "Resident Evil 4", ["Acción", "Terror"], 95, 980],
  [1196590, "Resident Evil Village", ["Acción", "Terror"], 90, 1680], [1817070, "Marvel's Spider-Man Remastered", ["Acción", "Aventura"], 94, 1150],
  [1888930, "The Last of Us Part I", ["Acción", "Aventura"], 76, 1070], [2358720, "Black Myth: Wukong", ["Acción", "RPG"], 96, 440],
  [524220, "NieR:Automata", ["Acción", "RPG"], 95, 2600], [1172380, "STAR WARS Jedi: Fallen Order", ["Acción", "Aventura"], 88, 2200],
  [1774580, "STAR WARS Jedi: Survivor", ["Acción", "Aventura"], 72, 940], [381210, "Dead by Daylight", ["Acción", "Terror"], 81, 3300],
  [1659040, "Hi-Fi RUSH", ["Acción", "Indie"], 96, 1030], [268910, "Cuphead", ["Acción", "Indie"], 96, 2900],
  [1151640, "Horizon Zero Dawn", ["Acción", "Aventura"], 88, 2000], [252490, "Rust", ["Acción", "Aventura"], 87, 3700],
  [1623730, "Palworld", ["Acción", "Aventura"], 92, 670], [1332010, "Stray", ["Aventura", "Indie"], 97, 1240],
  [1172620, "Sea of Thieves", ["Aventura"], 83, 1050], [1030300, "Hogwarts Legacy", ["Aventura", "RPG"], 87, 1030],
  [489830, "The Elder Scrolls V: Skyrim Special Edition", ["RPG", "Aventura"], 94, 3200],
  [377160, "Fallout 4", ["RPG"], 82, 3700], [22380, "Fallout: New Vegas", ["RPG"], 95, 5500],
  [1716740, "Starfield", ["RPG", "Aventura"], 62, 810], [238960, "Path of Exile", ["RPG"], 87, 4300],
  [219990, "Grim Dawn", ["RPG"], 93, 3600], [391540, "Undertale", ["Indie", "RPG"], 96, 3600],
  [892970, "Valheim", ["Aventura", "Indie"], 94, 1750], [105600, "Terraria", ["Aventura", "Indie"], 97, 4800],
  [322330, "Don't Starve Together", ["Indie", "Aventura"], 96, 3500], [646570, "Slay the Spire", ["Indie", "Estrategia"], 97, 2700],
  [504230, "Celeste", ["Indie"], 97, 3000], [1794680, "Vampire Survivors", ["Indie"], 97, 1200],
  [1966720, "Lethal Company", ["Indie", "Terror"], 97, 740], [739630, "Phasmophobia", ["Indie", "Terror"], 96, 1900],
  [108600, "Project Zomboid", ["Simulación", "Indie"], 94, 4000], [294100, "RimWorld", ["Simulación", "Estrategia"], 97, 2900],
  [427520, "Factorio", ["Simulación", "Estrategia"], 97, 3100], [526870, "Satisfactory", ["Simulación", "Aventura"], 96, 2300],
  [255710, "Cities: Skylines", ["Simulación", "Estrategia"], 92, 4000], [1222670, "The Sims 4", ["Simulación"], 72, 2800],
  [289070, "Sid Meier's Civilization VI", ["Estrategia"], 89, 3400], [281990, "Stellaris", ["Estrategia", "Simulación"], 89, 3500],
  [394360, "Hearts of Iron IV", ["Estrategia"], 89, 3800], [1158310, "Crusader Kings III", ["Estrategia", "RPG"], 90, 1900],
  [730, "Counter-Strike 2", ["Shooter"], 86, 900], [578080, "PUBG: BATTLEGROUNDS", ["Shooter"], 60, 3300],
  [1172470, "Apex Legends", ["Shooter"], 78, 1900], [359550, "Tom Clancy's Rainbow Six Siege", ["Shooter"], 87, 3700],
  [220, "Half-Life 2", ["Shooter"], 97, 7700], [546560, "Half-Life: Alyx", ["Shooter", "Aventura"], 98, 2400],
  [1144200, "Ready or Not", ["Shooter", "Simulación"], 89, 740], [1237970, "Titanfall 2", ["Shooter", "Acción"], 95, 3000],
  [230410, "Warframe", ["Shooter", "Acción"], 87, 4300], [400, "Portal", ["Puzzle"], 98, 6100],
  [753640, "Outer Wilds", ["Puzzle", "Aventura"], 96, 2300], [736260, "Baba Is You", ["Puzzle", "Indie"], 97, 2500],
  [210970, "The Witness", ["Puzzle", "Indie"], 88, 3800], [1551360, "Forza Horizon 5", ["Carreras", "Simulación"], 91, 1500],
  [244210, "Assetto Corsa", ["Carreras", "Simulación"], 90, 4100], [690790, "DiRT Rally 2.0", ["Carreras"], 85, 2400],
  [252950, "Rocket League", ["Deportes", "Carreras"], 86, 3900], [1811260, "EA SPORTS FC 24", ["Deportes"], 58, 780],
  // Dos sin género: el catálogo real los tiene, y así se ve qué pasa con el montón del final.
  [70, "Half-Life", [], 97, 9000], [570, "Dota 2", [], 81, 5000],
  // Al final, para no mover el reparto de arriba: el de la temporada 2026, para la colección de carreras.
  [3059520, "F1 25: 2026 Season Pack", ["Carreras", "Deportes"], 80, 300],
  [2483190, "Forza Horizon 6", ["Carreras", "Simulación"], 90, 190], [1849250, "EA SPORTS WRC", ["Carreras", "Deportes"], 78, 1100],
];
// Steam's play-mode categories, so the detail shows its mode chips in the preview.
const demoModes = [["Un jugador", "Cooperativo en línea", "Multijugador"], ["Un jugador"], ["Un jugador", "Multijugador"]];
const game = ([appId, name, genres, score, released]: (typeof sample)[number], index: number): CatalogGame => ({
  id: appId, app_id: appId, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name,
  credit_cost_per_hour: 0, copies_total: 1, copies_available: 1, availability_state: "ready",
  header_image: art(appId, "header.jpg"), capsule_image: art(appId, "library_600x900.jpg"), hero_image: art(appId, "library_hero.jpg"),
  genres, tags: genres, categories: demoModes[index % demoModes.length], steam_review_score: score, steam_review_count: 50000 - index * 1500, recommendation_count: 90000 - index * 3000,
  release_date: daysAgo(released), short_description: `${name}: un resumen breve de qué se trata el juego, en dos o tres líneas, para decidir si es el que querías abrir antes de que arranque.`, has_downloads: true, availableSourceCount: 2,
});
// `?uiDemo=1&demoCatalog=600` repeats the sample up to that many games (unique ids), to test scrolling a long catalog.
const demoCatalogSize = () => (typeof window === "undefined" ? 0 : Number(new URLSearchParams(window.location.search).get("demoCatalog")) || 0);
export const demoCatalog: CatalogGame[] = /* @__PURE__ */ Array.from({ length: Math.max(sample.length, demoCatalogSize()) }, (_, index) => {
  const base = game(sample[index % sample.length], index % sample.length);
  const copy = Math.floor(index / sample.length);
  return copy ? { ...base, id: base.id * 1000 + copy, name: `${base.name} ${copy + 1}`, slug: `${base.slug}-${copy + 1}` } : base;
});

/** What the sample Steam store features (catalog banner); 999999 is a featured game the catalog does not have. */
export const demoFeaturedAppIds = [553850, 999999, 1245620, 1086940, 2215430, 1091500, 1174180];

/**
 * La biblioteca del jugador de muestra: **dos de cada tres juegos del catálogo** (Seba, 2026-11-28). Antes eran
 * nueve, y con nueve juegos la grilla, los mazos y la colmena no se miden: ningún mazo llegaba a tener cuerpo y
 * nunca se veía el gordo al lado del flaco. Al tomar dos de cada tres se mantiene el reparto por género del
 * catálogo, así que queda un mazo de veintipico y alguno de uno solo.
 *
 * `?uiDemo=1&demoLibrary=N` la recorta a N juegos, para volver a ver una biblioteca chica o vacía.
 */
export const demoLibraryMembers = (): CatalogGame[] => {
  const asked = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("demoLibrary");
  const members = demoCatalogSize() ? demoCatalog.slice(0, 80) : demoCatalog.filter((entry, index) => index % 3 !== 2 || [3059520, 2483190, 1849250].includes(entry.app_id as number));
  const size = Number(asked);
  return asked !== null && Number.isInteger(size) && size >= 0 ? members.slice(0, size) : members;
};

/** Folder snapshot: the sample library's installed games are on disk. */
export function demoInstalledStatuses(): Record<string, { folder: string; installed: boolean }> {
  return Object.fromEntries(demoGames.filter(entry => entry.installed).map(entry => [String(entry.app_id), { folder: entry.folder, installed: true }]));
}

/** Game folders on disk for the sample library (what the launcher's local-games scan returns). */
export function demoLocalGames(): Array<{ id: number; name: string }> {
  return demoGames.filter(entry => entry.installed && entry.app_id).map(entry => ({ id: entry.app_id as number, name: entry.name }));
}

export function queryDemoCatalog(params: CatalogQueryParams): CatalogQueryResult {
  const query = (params.query ?? "").trim().toLowerCase();
  let items = demoCatalog.filter(item =>
    (!query || item.name.toLowerCase().includes(query) || (item.genres ?? []).some(genre => genre.toLowerCase().includes(query)))
    && (!params.app_ids?.length || params.app_ids.includes(item.app_id ?? -1))
    && (!params.game_ids?.length || params.game_ids.includes(item.id))
    && (!params.genres?.length || params.genres.some(genre => item.genres?.includes(genre)))
    && (!params.max_age_days || (Date.now() - Date.parse(String(item.release_date))) / 86400000 <= params.max_age_days));
  const direction = params.sort_direction === "asc" ? 1 : -1;
  const key = params.sort_by;
  if (key === "name") items = [...items].sort((a, b) => a.name.localeCompare(b.name) * (direction === 1 ? 1 : -1));
  else if (key === "release-date") items = [...items].sort((a, b) => String(a.release_date).localeCompare(String(b.release_date)) * direction);
  else if (key === "steam-review-score") items = [...items].sort((a, b) => ((a.steam_review_score ?? 0) - (b.steam_review_score ?? 0)) * direction);
  else items = [...items].sort((a, b) => ((a.recommendation_count ?? 0) - (b.recommendation_count ?? 0)) * direction);
  const offset = params.offset ?? 0, limit = params.limit ?? items.length;
  return { items: limit === 0 ? [] : items.slice(offset, offset + limit), total: items.length };
}
