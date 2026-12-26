import { invoke } from "@tauri-apps/api/core";
import { narrate } from "../narrationLog";
import { getSteamStoreLanguage } from "../i18n";
import { localizeLauncherText } from "../launcherText";
import { ensureExecutionProfile } from "./ExecutionProfiles";
import type { CatalogGame } from "../types";
import type { DigitalGameRecord } from "./DigitalCatalog";
import { demoInstalledStatuses, demoLocalGames, uiDemo } from "../devDemo/uiDemo";

/** The library manager's verdict on whether a game runs on this PC (launcher: game_library_manager/run_checks.py). */
export interface RunCheck { state: "checked" | "cantRun"; at: string; detail: string; seconds?: number }
export interface ProcessExecutionResult {
  ok: boolean;
  action: "play" | "uninstall" | "status" | "snapshot" | "open-folder" | "settings" | "save-settings" | "local-games" | "probe-source" | "game-options" | "save-game-options" | "repair-language" | "install-setup" | "game-log" | "game-analyze" | "game-repair" | "import-drives" | "import-scan" | "import-run" | "set-label" | "library-list" | "library-plan" | "library-space" | "library-drives" | "library-drive-move" | "library-drive-evacuate" | "library-batch" | "library-relocate-plan" | "library-relocate" | "library-relocate-finish" | "library-autofreeze" | "freeze" | "deep-freeze" | "thaw" | "freeze-recover" | "steam-status" | "steam-save-settings" | "steam-sync" | "steam-install" | "steam-link-start" | "steam-link-poll" | "steam-account-remove" | "launch-diagnose" | "restore-language" | "auto-fix" | "save-learned-fix" | "open-launcher" | "verify-run";
  app_id: number;
  name?: string;
  pid?: number;
  exit_code?: number;
  stdout?: string;
  stderr?: string;
  error?: string;
  command: string;
  folder?: string;
  installed?: boolean;
  backup_requires_password?: boolean;
  settings?: DigitalStorageSettings;
  /** Why the games folder may keep games from running (long, accents or symbols); empty when it is fine. */
  games_root_warning?: string;
  options?: DigitalLaunchOptions;
  executables?: string[];
  archives?: string[];
  changed?: string[];
  /** The launch checks (action "launch-diagnose"). */
  /** What the automatic fix really changed (action "auto-fix"): the fix to share if the game then opens. */
  fix?: { steam: boolean; launchers: string[]; language: "keep" | null; runtimes: string[]; fixBackup: boolean; runAsAdmin: boolean } | null;
  check?: RunCheck;
  skipped?: "running" | "frozen" | "freezing";
  /** A linked game's options. A Steam game: `command` is the one the user set ("" = `default_command`). A folder's game
   *  (`kind: "folder"`): `options` and `executables` as any game of the library (executable, arguments, administrator). */
  linked?: boolean;
  kind?: "steam" | "folder";
  default_command?: string;
  steps?: Array<{ id: string; ok: boolean; detail: string }>;
  checks?: Array<{ id: string; ok: boolean | null; [value: string]: unknown }>;
  log?: string;
  /** The end of the game installer's own log (setup*.exe), when it ran. */
  installer_log?: string;
  plan?: RelocationPlan;
  relocated?: { app_id: number; ok: boolean; mode?: "move" | "link"; already?: boolean; error?: string };
  left?: string[];
  analysis?: GameAnalysis;
  library?: LibraryGame[];
  drives?: ImportDrive[];
  candidates?: ImportCandidate[];
  /** The player stopped the import scan: `candidates` are the games found until then. */
  cancelled?: boolean;
  transfers?: LibraryTransfer[];
  usage?: LibraryUsage;
  plans?: LibraryPlan[];
  summary?: LibrarySummary;
  space?: LibrarySpace;
  /** in_use_folder: the folder Windows would not rename or move because programs hold it (library-batch). */
  results?: Array<{ app_id: number; ok: boolean; error?: string; in_use_folder?: string; /** The installation files still on disk (libraryRepair "unpack_sources"). */ files?: string[] }>;
  file?: string;
  needs_repair?: boolean;
  errors?: Array<{file: string; error: string}>;
  games?: Array<{id: number; name: string}>;
  statuses?: Record<string, { folder: string; installed: boolean }>;
}

export interface ImportDrive { path: string; label: string; total_bytes: number; free_bytes: number }
/** A fixed disk as Manager › Space shows it: `primary` holds the games folder, `enabled` a library folder of its own,
 *  `install` is where new games go now (the most room), `temporary` holds the downloads' temporary folder. */
/** A disk in Manager › Space (apps/launcher/game_library_manager/drives.py). `install` / `temporary`: the next game is
 *  installed / downloaded here (Game Access picks the fastest allowed disk with room). */
export interface LibraryDrive extends ImportDrive { letter: string; name: string; primary: boolean; enabled: boolean; folder: string; download_folder?: string; games: number; temporary: boolean; install: boolean;
  /** What the player allowed the disk for. */ roles?: { install: boolean; download: boolean };
  kind?: DriveKind; model?: string; /** How it is plugged in, and whether that is a USB port (slower, whatever the disk is). */ bus?: string; external?: boolean;
  /** Whether Windows already told us what this disk is. */ known?: boolean;
  /** What it suits: fast disks for installing, big or slow ones for downloads. */ recommended?: DriveRole[];
  /** What it keeps free after a game lands on it, and whether it is already under that (then it takes nothing new). */ reserve_bytes?: number; too_full?: boolean }
export type DriveKind = "nvme" | "ssd" | "hdd" | "unknown";
export type DriveRole = "install" | "download";
/** Free a disk (drives.py evacuate_plan / evacuate). */
export interface DriveEvacuation { ok: boolean; error?: string; source?: string; bytes?: number; started?: boolean; cancelled?: boolean;
  moves?: { app_id: number; name: string; bytes: number; target: string; folder: string }[];
  skipped?: { app_id: number; name: string; reason: "frozen" | "unfinished" }[];
  short?: { drive: string; missing_bytes: number }[];
  results?: { app_id: number; ok: boolean; cancelled?: boolean; error?: string }[] }
export interface ImportCandidate { id: string; name: string; path: string; kind: "steam" | "folder"; source: "steam" | "library" | "downloads"; app_id: number | null; app_id_file?: string; size_bytes: number; executable: string; can_move: boolean; folder_name?: string; duplicate_of?: string }
export interface ImportItem { app_id: number; name: string; path: string; mode: "link" | "move"; kind: "steam" | "folder"; executable: string }
export interface LibraryUsage { by_day: Record<string, number>; by_month: Record<string, number> }
export interface LibraryPlanAction { code: string; label: string; bytes?: number }
export interface LibraryPlan { app_id: number; name: string; actions: LibraryPlanAction[]; freed_bytes?: number; delete_sources?: boolean; error?: string }
export interface LibraryIssue { code: string; message: string; bytes?: number; /** `duplicate_folder`: the folders the player picks from. */ folders?: string[] }
export interface LibraryTransfer { app_id: number; name: string; folder: string; active: boolean; size_bytes: number | null }
export interface LibraryGame { app_id: number | null; /** Whether it was tried to run here, and how it went. */ run_check?: RunCheck | null; issues: LibraryIssue[]; /** A folder identified by its emulator/fix file that lacks its AppID in the name. */ misnamed?: boolean; standard: boolean; reclaimable_bytes: number; transfer_bytes: number | null; transfer_active: boolean; partial?: boolean; unfinished?: boolean; transfer_kind?: "pieces" | "other" | ""; /** Where a stopped download goes on (the Download Manager's retry). */ resume_step?: "download" | "extract" | ""; /** In ERROR with its download stopped and nothing left in the temporary root: processed as it is by Retry. */ stalled?: boolean; name: string; state: string; folder: string; installed: boolean; needs_repair: boolean; error: string; warning: string; size_bytes: number | null; /** Owned on Steam, not installed: what it takes once installed, from Steam's own data. */ install_size_bytes?: number; plays?: number; last_played?: string; /** When the game came into the library (its log's first line). */ added_at?: string; linked?: boolean; link_kind?: "steam" | "folder"; /** The Steam account that owns a Steam game (state "steam_owned": owned, not installed). */ steam_owner?: SteamOwner; /** The account library a store's game is in (apps/launcher/account_registry.py); none: Game Access's own library. */ library?: AccountLibrary; queued?: boolean; source_title?: string; source_provider?: string; /** The link the download used (magnet or address). */ source_link?: string; label?: string; frozen?: FreezeLevel; frozen_bytes?: number | null; original_bytes?: number | null; /** A move into the library cut short (the app or the PC went off): its half-made copy waits to go on. */ move_pending?: { percent: number; target: string; bytes: number } }
export interface SteamOwner { id64: string; account: string; persona: string; remembered: boolean }
export interface AccountLibrary { store: "steam"; account_id: string; account: string }
/** "freeze": Windows compression, playable as it is; "deep": one 7-Zip archive, thawed before it runs. */
export type FreezeLevel = "freeze" | "deep";
export interface LibrarySummary { count: number; by_state: Record<string, number>; needs_repair: number; nonstandard: number; partial_downloads: number; used_bytes: number; transfers_bytes: number; reclaimable_bytes: number; frozen_saved_bytes?: number; disk_free_bytes?: number; disk_total_bytes?: number; linked_count?: number; linked_bytes?: number }
export interface LibrarySpace { ok: boolean; needed_bytes: number; free_bytes: number; message: string }
export type LibraryBatchAction = "uninstall" | "steam_uninstall" | "repair" | "analyze" | "adopt" | "discard_transfer" | "linked_delete" | "linked_move" | "linked_move_resume" | "linked_move_discard" | "manual_fixed";
export interface GameAnalysis { state: "empty" | "extract" | "setup" | "blocked" | "ready"; ready: boolean; warning: string; needs: string[]; executable: string }
export interface RelocationGame { app_id: number; name: string; folder: string; size_bytes: number; same_disk: boolean; fits: boolean; taken: boolean; must_move: boolean }
export interface RelocationPlan { target: string; games: RelocationGame[]; copy_bytes: number; free_bytes: number; room: boolean }
export interface DigitalStorageSettings { games_root: string; temporary_root: string; previous_roots: string[]; delete_download_sources?: boolean; auto_freeze?: boolean;
  /** Days without playing before a game is compressed; deep freeze at three times that (30, 60 or 90). */ auto_freeze_days?: number;
  /** What each disk keeps free after a game lands on it: the smaller of the two (game_library_manager/storage.keep_free). */ free_reserve?: { percent: number; gb: number } }
export interface DigitalLaunchOptions { executable: string; arguments: string; administrator: boolean; language: string; backupEnabled?: boolean; backupArchive?: string }

/** The launcher sends errors and warnings as keys of the app's translations (ui_text.py): said in the app's language. */
const localizeGame = (game: LibraryGame): LibraryGame => ({
  ...game, error: localizeLauncherText(game.error), warning: localizeLauncherText(game.warning),
  issues: game.issues?.map(issue => ({ ...issue, message: localizeLauncherText(issue.message) })),
});
const localizeResult = (result: ProcessExecutionResult): ProcessExecutionResult => ({
  ...result,
  ...(result.library ? { library: result.library.map(localizeGame) } : {}),
  ...(result.results ? { results: result.results.map(row => ({ ...row, error: localizeLauncherText(row.error) ?? undefined })) } : {}),
  ...(result.relocated ? { relocated: { ...result.relocated, error: localizeLauncherText(result.relocated.error) ?? undefined } } : {}),
  ...(result.plans ? { plans: result.plans.map(plan => ({ ...plan, error: localizeLauncherText(plan.error) ?? undefined, actions: plan.actions.map(action => ({ ...action, label: localizeLauncherText(action.label) })) })) } : {}),
});

const hasTauriRuntime = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/**
 * Dedicated Process Manager for the Digital tab.
 *
 * Runs the dedicated Digital folder lifecycle and resolves a local game executable
 * by passing them to the Python process runner (`digital_process_runner.py`) via Tauri.
 */
export class DigitalProcessManager {
  private snapshotPending: Promise<ProcessExecutionResult> | null = null;
  executePlay(game: CatalogGame, record?: DigitalGameRecord, workingDir?: string): Promise<ProcessExecutionResult> {
    return this.execute("play", game, record, workingDir);
  }

  async executeUninstall(game: CatalogGame, record?: DigitalGameRecord, workingDir?: string): Promise<ProcessExecutionResult> {
    return this.execute("uninstall", game, record, workingDir);
  }

  status(game: CatalogGame): Promise<ProcessExecutionResult> { return this.execute("status", game); }

  /** The game's folder; `download`: the temporary download folder while the download is there (the game's otherwise);
   *  a path: that one of the folders of a game that has two. */
  openFolder(game: CatalogGame, which?: string): Promise<ProcessExecutionResult> { return this.execute("open-folder", game, undefined, undefined, which); }

  settings() { return this.execute("settings", {id:0,name:""} as CatalogGame); }
  async saveSettings(values: DigitalStorageSettings) { return this.execute("save-settings", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify(values)); }
  localGames() { return this.execute("local-games", {id:0,name:""} as CatalogGame); }
  gameOptions(game: CatalogGame) { return this.execute("game-options", game); }
  /** Only what is sent changes; the rest stays as it was saved. */
  saveGameOptions(game: CatalogGame, options: Partial<DigitalLaunchOptions>) { return this.execute("save-game-options", game, undefined, undefined, JSON.stringify(options)); }
  analyzeGame(game: CatalogGame) { return this.execute("game-analyze", game); }
  repairGame(game: CatalogGame) { return this.execute("game-repair", game); }
  gameLog(game: CatalogGame) { return this.execute("game-log", game); }
  /** `heal`: "Refresh" first looks again at the library's broken folders (a game unpacked by hand becomes ready). */
  libraryList(heal = false) { return this.execute("library-list", {id:0,name:""} as CatalogGame, undefined, undefined, heal ? JSON.stringify({ heal: true }) : undefined).then(localizeResult); }
  libraryPlan(appIds: number[]) { return this.execute("library-plan", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ app_ids: appIds })).then(localizeResult); }
  /** With the game, what an unfinished download of it already has on disk counts. */
  librarySpace(bytes: number, appId?: number, name?: string) { return this.execute("library-space", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ bytes, app_id: appId ?? 0, name: name ?? "" })); }
  /** Moving the library to `target`: the games outside it, their sizes and whether they fit there. */
  relocatePlan(target: string) { return this.execute("library-relocate-plan", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ target })); }
  /** One game into `target` ("move"), or linked where it is ("link"; an unfinished or deep-frozen game always moves). */
  async relocate(appId: number, target: string, mode: "move" | "link") { return this.execute("library-relocate", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ app_id: appId, target, mode })).then(localizeResult); }
  /** After the moves: the old games folders with nothing of ours left leave the list. */
  async relocateFinish() { return this.execute("library-relocate-finish", {id:0,name:""} as CatalogGame); }
  async libraryBatch(action: LibraryBatchAction, appIds: number[]) {
    const result = await this.execute("library-batch", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ action, app_ids: appIds })).then(localizeResult);
    // The app log says what each library action did, not only the launcher's own log.
    const results = (result as { results?: Array<{ app_id: number; ok: boolean; error?: string }> }).results ?? [];
    const failed = results.filter(item => !item.ok);
    void narrate(`Library ${action} on ${appIds.join(", ")}: ${results.length - failed.length} done, ${failed.length} failed`
      + failed.map(item => `; AppID ${item.app_id}: ${item.error ?? "?"}`).join(""), { area: "LIBRARY", level: failed.length ? "WARN" : "INFO" });
    return result;
  }
  /** A game with two folders: this one stays, the others are deleted. */
  /** A step of repairing a game: what is left to unpack it from, unpacking it again, or how its test went. */
  libraryRepair(action: "unpack_sources" | "unpack_again" | "mark_test", appId: number, name: string, extra: { passed?: boolean; error?: string } = {}) { return this.execute("library-batch", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ action, app_ids: [appId], name, ...extra })).then(localizeResult); }
  libraryDeleteFolder(appId: number, folder: string) { return this.execute("library-batch", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ action: "delete_folder", app_ids: [appId], folder })).then(localizeResult); }
  /** The player says which file opens a game: remembered for Play, and its folder is marked ready. */
  librarySetExecutable(appId: number, name: string, executable: string) { return this.execute("library-batch", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ action: "set_executable", app_ids: [appId], name, executable })).then(localizeResult); }
  importDrives() { return this.execute("import-drives", {id:0,name:""} as CatalogGame); }
  /** Manager › Space: the fixed disks and the library's folder on each (drives.py); with `drive`, one turned on or off. */
  libraryDrives(change?: { drive: string; on: boolean; role?: DriveRole } | { profile: true; only_missing: boolean }) { return this.execute("library-drives", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify(change ?? {})).then(localizeResult) as Promise<{ drives?: LibraryDrive[] }>; }
  /** One library game to the library's folder on another disk; its progress is the game's move progress file. */
  /** Free a disk: `planOnly` checks what would move and whether it fits; otherwise it moves (checked first). */
  libraryDriveEvacuate(source: string, target: string, planOnly = false) { return this.execute("library-drive-evacuate", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ source, target, plan_only: planOnly })).then(localizeResult) as Promise<{ evacuate?: DriveEvacuation }>; }
  libraryDriveMove(appId: number, target: string) { return this.execute("library-drive-move", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ app_id: appId, target })).then(localizeResult) as Promise<{ moved?: { ok: boolean; cancelled?: boolean; error?: string; moved_bytes?: number; seconds?: number } }>; }
  importScan(drives: string[], folders: string[] = []) { return this.execute("import-scan", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ drives, folders })); }
  async importRun(items: ImportItem[]) { return this.execute("import-run", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ items })); }
  /** Steam Account Manager: the local Steam client, its accounts and who owns each game. */
  steamStatus() { return this.execute("steam-status", {id:0,name:""} as CatalogGame); }
  steamSaveSettings(values: Record<string, unknown>) { return this.execute("steam-save-settings", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify(values)); }
  /** Steam's own sign-in page, opened in the browser by the launcher through the GameAccess server (`api`). */
  steamLinkStart(api: string) { return this.execute("steam-link-start", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ api })); }
  /** Whether that sign-in ended; when it did, the account is registered and its library synced. */
  steamLinkPoll(api: string, state: string) { return this.execute("steam-link-poll", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ api, state })); }
  /** The account's whole library leaves Game Access; Steam and the games on disk are not touched. */
  steamAccountRemove(accountId: string) { return this.execute("steam-account-remove", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ account_id: accountId })); }
  /** Sync the registered accounts' libraries whole; `refresh` asks Steam again for the owned games. */
  steamSync(refresh = false, auto = false, api = "") { return this.execute("steam-sync", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ refresh, auto, api })); }
  /** Steam installs the game itself: it asks the library folder and checks the space. */
  steamInstall(appId: number, name: string) {
    void narrate(`Steam AppID ${appId} · install handed to Steam for '${name}'.`, { area: "LIBRARY" });
    return this.execute("steam-install", { id: appId, app_id: appId, name } as CatalogGame);
  }
  /** Why a game may not open (the launch dialog's error mode): the launcher's checks, each `{ id, ok, ... }`. */
  diagnoseLaunch(game: CatalogGame) { return this.execute("launch-diagnose", game); }
  /** The launch dialog's "fix it for me": starts Steam if the game uses it, thaws, re-applies the fix backup and puts the language files back. */
  autoFix(game: CatalogGame, serverFix?: object | null) { return this.execute("auto-fix", game, undefined, undefined, JSON.stringify(serverFix ?? {})); }
  /** Library manager: starts the game, sees whether it stays open, closes it and keeps the verdict (`check`). `skipped`: it was already running, or frozen; `force`: one already running is closed and tried again. */
  verifyRun(game: CatalogGame, force = false) { return this.execute("verify-run", game, undefined, undefined, force ? JSON.stringify({ force: true }) : undefined); }
  /** A linked game's launch command ("" goes back to the default one). */
  saveLaunchCommand(game: CatalogGame, command: string) { return this.execute("save-game-options", game, undefined, undefined, JSON.stringify({ command })); }
  /** Opens a store launcher (epic, ubisoft, ea, rockstar, paradox, battlenet) so the player can sign in there. */
  openLauncher(game: CatalogGame, launcher: string) { return this.execute("open-launcher", game, undefined, undefined, launcher); }
  /** Keeps what made the game run in its execution profile (`learnedFix`). */
  saveLearnedFix(game: CatalogGame, fix: object) { return this.execute("save-learned-fix", game, undefined, undefined, JSON.stringify(fix)); }
  /** Puts back the language files a repair changed and stops Game Access from changing this game's language. */
  keepLanguage(game: CatalogGame) { return this.execute("restore-language", game); }
  repairLanguage(game: CatalogGame) { return this.execute("repair-language", game); }
  /** Free disk space from a game nobody plays (only games Game Access owns, never linked ones). */
  async freeze(game: CatalogGame, level: FreezeLevel) { return this.execute(level === "deep" ? "deep-freeze" : "freeze", game); }
  async thaw(game: CatalogGame) { return this.execute("thaw", game); }
  /** After a closed app: every freeze cut short, put back in a safe state by the launcher (or still running). */
  freezeRecover() { return this.execute("freeze-recover", {id:0,name:""} as CatalogGame); }
  /** Compress at most one game unused for the given days (Windows compression). */
  autoFreeze(days = 30) { return this.execute("library-autofreeze", {id:0,name:""} as CatalogGame, undefined, undefined, JSON.stringify({ freeze_days: days })); }
  /** The player's own name for the game in their library; "" goes back to the download source's name. */
  setLabel(game: CatalogGame, label: string) { return this.execute("set-label", game, undefined, undefined, label); }
  /** How healthy a download source is (seeds and peers of a torrent, or whether a direct link answers). Checked locally. */
  probeSource(game: CatalogGame, source: string) { return this.execute("probe-source", game, undefined, undefined, source); }

  snapshot(games: CatalogGame[]): Promise<ProcessExecutionResult> {
    // Keep one native query even if callers change or a view is remounted.
    if (this.snapshotPending) return this.snapshotPending;
    const pending = this.execute("snapshot", { id: 0, app_id: 0, name: "" } as CatalogGame, undefined, undefined, JSON.stringify(games.map(g => ({ id: g.app_id ?? g.id, name: g.name }))));
    this.snapshotPending = pending;
    const clear = () => { if (this.snapshotPending === pending) this.snapshotPending = null; };
    void pending.then(clear, clear);
    return pending;
  }

  private async execute(action: ProcessExecutionResult["action"], game: CatalogGame, record?: DigitalGameRecord, workingDir?: string, payload?: string): Promise<ProcessExecutionResult> {
    const appId = record?.id ?? game.app_id ?? game.id;
    const name = record?.name ?? game.name;
    const autoInstalled = record?.auto_installed ?? (game as any).auto_installed ?? false;
    const command = payload ?? (action === "play" ? record?.playProcess || "" : "");
    if (action === "play" || action === "uninstall") void narrate(`Digital AppID ${appId} · ${action} requested for '${name}'; auto-installed=${autoInstalled}; executable selection=${command ? "configured" : "discovery"}.`, { area: "DIGITAL_EXECUTION" });
    try {
      if (hasTauriRuntime()) {
        if (action === "play") {
          void narrate(`Digital AppID ${appId} · checking game folder and backup requirements before launch.`, { area: "DIGITAL_EXECUTION" });
          const backup = await invoke<ProcessExecutionResult>("run_digital_process", { action: "status", appId, name, command: "", workingDir: null, autoInstalled });
          if (!backup.ok) throw new Error(backup.error || "No se pudo verificar el respaldo Digital.");
          await ensureExecutionProfile(appId);
        }
        const result = await invoke<ProcessExecutionResult>("run_digital_process", {
          action, appId, name, command, workingDir: null, autoInstalled, language: getSteamStoreLanguage(),
        });
        if (!result.ok) throw new Error(result.error || result.stderr || `El proceso terminó con código ${result.exit_code ?? "desconocido"}`);
        if (action === "play" || action === "uninstall") void narrate(`Digital AppID ${appId} · ${action} completed; ok=${result.ok}, pid=${result.pid ?? "none"}, exit=${result.exit_code ?? "running"}; folder=${result.folder ?? "unknown"}.`, { area: "DIGITAL_EXECUTION" });
        return result;
      }
      return { ok: true, action, app_id: appId, name, command, installed: false, statuses: action === "snapshot" && import.meta.env.DEV && uiDemo() ? demoInstalledStatuses() : {}, ...(action === "local-games" && import.meta.env.DEV && uiDemo() ? { games: demoLocalGames() } : {}), ...(action === "play" ? { pid: 12345 } : { exit_code: 0 }) };
    } catch (error) {
      void narrate(`Digital AppID ${appId} · ${action}: ${error instanceof Error ? error.message : String(error)}`, { area: "DIGITAL_EXECUTION", level: "ERROR" });
      throw error;
    }
  }
}

export const digitalProcessManager = new DigitalProcessManager();
