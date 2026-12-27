import type { LibraryGame, LibraryPlan, LibrarySummary, LibraryTransfer, LibraryUsage } from "../catalog/DigitalProcessManager";

/** Sample library for design work in the browser (`?libraryDemo=1`, dev builds only): the real app reads it from the launcher. */
const GB = 1024 ** 3;
const row = (app_id: number, name: string, size: number, extra: Partial<LibraryGame> = {}): LibraryGame => ({
  app_id, name, state: "ready", folder: `C:\\games\\${app_id}-${name}-ready`, installed: true, needs_repair: false, error: "", warning: "",
  size_bytes: size * GB, plays: 0, last_played: "", added_at: new Date(Date.now() - (app_id % 97) * 86_400_000).toISOString(), issues: [], standard: true, reclaimable_bytes: 0, transfer_bytes: 0, transfer_active: false, ...extra,
});
const legacy = (extra: Partial<LibraryGame> = {}) => ({ state: "legacy", standard: false, warning: "Carpeta con formato anterior: no tiene estado en el nombre.", issues: [
  { code: "no_status", message: "Carpeta con formato anterior: no tiene estado en el nombre." }, { code: "no_log", message: "No tiene registro de historial." }], ...extra });


/**
 * Una biblioteca que pese (Seba, 2026-11-28): con una veintena de carpetas ninguna pantalla de Jugar se mide —los
 * mazos no llegaban a tener cuerpo y la colmena entraba de una—. Estos son juegos sanos, instalados y sin nada que
 * reparar, que es como está la mayor parte de una biblioteca de verdad; los casos raros de arriba (carpetas
 * viejas, descargas a medias, errores) son los que valen para el Manager y quedan como estaban.
 *
 * Los géneros no están acá: salen del catálogo de muestra por app id (devDemo/uiDemo.ts), y ahí el reparto es a
 * propósito disparejo, para ver el mazo de veintipico al lado del de uno solo.
 */
const PLAIN: Array<[number, string, number]> = [
  [271590, "Grand Theft Auto V", 95],
  [374320, "DARK SOULS III", 25],
  [582010, "Monster Hunter: World", 48],
  [601150, "Devil May Cry 5", 35],
  [1627720, "Lies of P", 55],
  [2050650, "Resident Evil 4", 67],
  [1196590, "Resident Evil Village", 48],
  [1817070, "Marvel's Spider-Man Remastered", 75],
  [1888930, "The Last of Us Part I", 79],
  [2358720, "Black Myth: Wukong", 130],
  [524220, "NieR:Automata", 48],
  [1172380, "STAR WARS Jedi: Fallen Order", 55],
  [1774580, "STAR WARS Jedi: Survivor", 147],
  [381210, "Dead by Daylight", 50],
  [1659040, "Hi-Fi RUSH", 25],
  [268910, "Cuphead", 4],
  [1151640, "Horizon Zero Dawn", 70],
  [252490, "Rust", 25],
  [1623730, "Palworld", 40],
  [870780, "Control", 42],
  [814380, "Sekiro: Shadows Die Twice", 25],
  [2215430, "Ghost of Tsushima", 75],
  [1091500, "Cyberpunk 2077", 70],
  [489830, "The Elder Scrolls V: Skyrim Special Edition", 12],
  [377160, "Fallout 4", 35],
  [22380, "Fallout: New Vegas", 10],
  [1716740, "Starfield", 125],
  [1030300, "Hogwarts Legacy", 85],
  [238960, "Path of Exile", 40],
  [219990, "Grim Dawn", 12],
  [1086940, "Baldur's Gate 3", 122],
  [1903340, "Clair Obscur: Expedition 33", 55],
  [730, "Counter-Strike 2", 37],
  [1172470, "Apex Legends", 75],
  [359550, "Tom Clancy's Rainbow Six Siege", 61],
  [220, "Half-Life 2", 8],
  [1144200, "Ready or Not", 60],
  [1237970, "Titanfall 2", 45],
  [553850, "HELLDIVERS 2", 60],
  [1332010, "Stray", 10],
  [1172620, "Sea of Thieves", 60],
  [526870, "Satisfactory", 15],
  [1850570, "DEATH STRANDING", 65],
  [294100, "RimWorld", 1.2],
  [427520, "Factorio", 2.1],
  [255710, "Cities: Skylines", 10],
  [1222670, "The Sims 4", 35],
  [108600, "Project Zomboid", 5],
  [400, "Portal", 3],
  [753640, "Outer Wilds", 10],
  [736260, "Baba Is You", 0.3],
  [210970, "The Witness", 4],
  [289070, "Sid Meier's Civilization VI", 15],
  [281990, "Stellaris", 12],
  [394360, "Hearts of Iron IV", 5],
  [1966720, "Lethal Company", 1.1],
  [739630, "Phasmophobia", 14],
  [1551360, "Forza Horizon 5", 115],
  [244210, "Assetto Corsa", 25],
  [252950, "Rocket League", 22],
];

/** Las horas jugadas y la última vez salen del app id, para que no cambien entre recargas. */
const plain = ([app_id, name, gb]: (typeof PLAIN)[number]): LibraryGame => row(app_id, name, gb, {
  plays: app_id % 23,
  last_played: app_id % 3 ? new Date(Date.now() - (app_id % 211) * 86_400_000).toISOString().slice(0, 19).replace("T", " ") : "",
});

export const demoGames: LibraryGame[] = [
  row(1577120, "The Quarry", 91.6, legacy()),
  row(1664220, "TRAIL OUT", 26.2, legacy({ installed: false, issues: [{ code: "setup", message: "Falta ejecutar el instalador (setup_trail_out.exe)." }, { code: "no_status", message: "Carpeta con formato anterior." }], warning: "Falta ejecutar el instalador (setup_trail_out.exe)." })),
  row(2421750, "Gunman Contracts - Stand Alone", 27.8, legacy({ reclaimable_bytes: 8.7 * GB, issues: [{ code: "no_status", message: "Carpeta con formato anterior." }, { code: "obsolete_backup", message: "Guarda una copia comprimida que duplica el juego entero.", bytes: 8.7 * GB }] })),
  row(3844750, "FlatOut 4: Total Insanity VR", 54.8, legacy({ reclaimable_bytes: 19.5 * GB, plays: 3, issues: [{ code: "no_status", message: "Carpeta con formato anterior." }, { code: "obsolete_backup", message: "Guarda una copia comprimida que duplica el juego entero.", bytes: 19.5 * GB }] })),
  row(1145360, "Hades", 15, { state: "linked", linked: true, link_kind: "steam", folder: "D:\\SteamLibrary\\steamapps\\common\\Hades", plays: 4, last_played: "2026-10-16 20:00:00",
    steam_owner: { id64: "76561198000000001", account: "importech_cba", persona: "blackzillatron", remembered: true },
    library: { store: "steam", account_id: "76561198000000001", account: "blackzillatron" } }),
  // Another linked account's game, owned and not installed: Steam installs it.
  row(892970, "Valheim", 0, { state: "steam_owned", linked: true, link_kind: "steam", installed: false, folder: "", size_bytes: null,
    steam_owner: { id64: "76561198000000002", account: "", persona: "Sofi", remembered: false }, library: { store: "steam", account_id: "76561198000000002", account: "Sofi" } }),
  row(105600, "Terraria", 0.4, { state: "linked", linked: true, link_kind: "folder", folder: "E:\\Juegos\\Terraria", plays: 9, last_played: "2026-10-27 19:30:00" }),
  row(367520, "Hollow Knight", 9.1, { state: "linked", linked: true, link_kind: "folder", folder: "F:\\Juegos\\Hollow Knight", plays: 3, move_pending: { percent: 42, target: "C:\\games\\367520-Hollow Knight", bytes: 3.8 * GB } }),
  row(620, "Portal 2", 14.6, { plays: 12, last_played: "2026-10-15 21:10:00", source_title: "Portal 2 v2.0.0.1 + All DLCs - Repack", source_provider: "SteamRIP" }),
  row(284160, "BeamNG.drive", 50, { frozen: "freeze", frozen_bytes: 20.9 * GB, original_bytes: 50 * GB, plays: 6, last_played: "2026-10-22 05:36:44" }),
  row(413150, "Stardew Valley", 0.7, { plays: 31, last_played: "2026-10-16 18:02:00" }),
  row(881100, "Noita", 1.6, { plays: 6 }),
  row(292030, "The Witcher 3", 50, { frozen: "deep", frozen_bytes: 21 * GB, original_bytes: 50 * GB, plays: 40, last_played: "2025-11-02 21:00:00" }),
  row(782330, "DOOM Eternal", 50, { frozen: "deep", frozen_bytes: 21 * GB, original_bytes: 50 * GB, plays: 12, last_played: "2025-09-14 22:30:00" }),
  row(363860, "MythForce", 7.1, legacy({ installed: false, transfer_bytes: 7.4 * GB, issues: [{ code: "extract", message: "Hay archivos comprimidos sin descomprimir." }], warning: "Hay archivos comprimidos sin descomprimir." })),
  row(3905450, "WheelMates", 7.2, { plays: 2 }),
  row(42910, "Magicka", 2.9, { queued: true, unfinished: true, state: "ERROR", standard: false, installed: false, needs_repair: true, error: "error intentando descomprimir Magicka.rar: contraseña incorrecta", issues: [{ code: "error", message: "error intentando descomprimir Magicka.rar: contraseña incorrecta" }] }),
  row(1245620, "ELDEN RING", 0, { state: "partial", installed: false, partial: true, transfer_bytes: 69.6 * GB, unfinished: true, transfer_kind: "pieces" }),
  row(1035510, "Ultimate Zombie Defense", 0, { state: "partial", installed: false, partial: true, transfer_bytes: 17.7 * GB, resume_step: "download" }),
  // Downloaded, but the unpacking ran out of disk: it goes on from the unpacking.
  row(1174180, "Red Dead Redemption 2", 0, { state: "ERROR", installed: false, transfer_bytes: 119.4 * GB, unfinished: true, resume_step: "extract" }),
  // Unpacked, but its installer failed: "Retry" processes the folder again (after any change in "Language and launch").
  row(690790, "DiRT Rally 2.0", 61.2, { state: "ERROR", standard: false, installed: false, needs_repair: true, error: "error intentando instalar setup.exe: el instalador terminó con código 4", issues: [{ code: "error", message: "error intentando instalar setup.exe: el instalador terminó con código 4" }] }),
  // The game is in the folder, but its last download got a 403: "Retry" processes the folder as it is.
  row(233720, "Surgeon_Simulator", 1.3, { state: "ERROR", standard: false, installed: false, unfinished: true, stalled: true, resume_step: "download", error: "403 Client Error: Forbidden", issues: [{ code: "error", message: "403 Client Error: Forbidden" }] }),
  row(1942280, "Brotato", 0.4, { state: "downloading", installed: false, transfer_bytes: 0.2 * GB, transfer_active: true }),
  ...PLAIN.map(plain),
];

const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
export const demoUsage: LibraryUsage = {
  by_day: Object.fromEntries([0, 1, 2, 3, 5, 6, 8, 9, 12].map((offset, index) => [day(offset), [3, 1, 4, 2, 5, 1, 2, 6, 3][index]])),
  by_month: { "2026-06": 21, "2026-07": 34, "2026-08": 18, "2026-09": 40, "2026-10": 27 },
};
export const demoTransfers: LibraryTransfer[] = [];
export const demoSummary: LibrarySummary = {
  count: 11, by_state: {}, needs_repair: 1, nonstandard: 5, partial_downloads: 3, used_bytes: 247 * GB, transfers_bytes: 96 * GB, reclaimable_bytes: 28 * GB, frozen_saved_bytes: 29.1 * GB,
  disk_free_bytes: 23 * GB, disk_total_bytes: 4000 * GB,
};

export function demoPlans(ids: number[]): LibraryPlan[] {
  return ids.map(id => {
    const game = demoGames.find(g => g.app_id === id)!;
    const actions = [{ code: "create_log", label: "Crear el registro del juego (su historial empieza ahora)" }, { code: "find_executable", label: "Detectar el ejecutable del juego" }] as LibraryPlan["actions"];
    for (const issue of game.issues) if (issue.code === "obsolete_backup") actions.push({ code: "delete_source", label: `Borrar ${game.name}_backup.rar (copia comprimida que duplica el juego)`, bytes: issue.bytes });
    actions.push({ code: "rename", label: `Renombrar la carpeta a ${id}-${game.name}-ready` });
    return { app_id: id, name: game.name, actions, freed_bytes: game.reclaimable_bytes, delete_sources: true };
  });
}
