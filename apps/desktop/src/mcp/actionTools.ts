/**
 * Manage and play: what the player asks their AI to do ("uninstall X", "freeze what I don't play", "download Y",
 * "open Z"). Each goes through the same code as its button, and what deletes or takes room asks the player in the app
 * first (confirm.ts). Long work (a download, a freeze) starts and answers at once; the AI follows it with
 * downloads_list and library_list.
 */
import { digitalCatalogService } from "../catalog/DigitalCatalog";
import { isDownloadHistory } from "../catalog/DigitalDownloadService";
import type { LibraryGame } from "../catalog/DigitalProcessManager";
import { activeDownloadService } from "../downloads/activeService";
import { digitalProcessManager } from "../catalog/DigitalProcessManager";
import { startFreezeJob, type FreezeOutcome } from "../freezeJobs";
import { translate } from "../i18n";
import { libraryScanState, scanLibrary } from "../libraryScan";
import { hideNotice, showNotice } from "../notice/notice";
import { noticeGame } from "../notice/noticeGame";
import type { CatalogGame } from "../types";
import { appActions } from "./appActions";
import { askPlayer, logAction } from "./confirm";
import { catalogGame } from "./discoverTools";
import { workingOn } from "./libraryTools";
import { gb, num, str, ToolError, type McpTool } from "./tools";

const appIdOf = (args: Record<string, unknown>): number => {
  const appId = num(args, "app_id");
  if (appId == null) throw new ToolError('"app_id" is needed (from library_list or catalog_search)');
  return appId;
};

/** The game in the library, scanned now if the library was never read. */
async function libraryEntry(appId: number): Promise<LibraryGame | undefined> {
  if (!libraryScanState().summary) await scanLibrary();
  return libraryScanState().games.find(game => game.app_id === appId);
}

async function installedGame(appId: number): Promise<{ entry: LibraryGame; game: CatalogGame }> {
  const working = workingOn(appId);
  if (working) throw new ToolError(`Game Access is still working on this game (${working}). Wait until tasks_list no longer shows it as active.`);
  const entry = await libraryEntry(appId);
  if (!entry?.installed) throw new ToolError(`app_id ${appId} is not installed. library_list shows what is.`);
  const game = await catalogGame(appId).catch(() => ({ id: appId, app_id: appId, name: entry.name.replace(/_/g, " ") } as CatalogGame));
  return { entry, game };
}

const digitalDownloadRecord = (appId: number) => activeDownloadService().getRecord?.(appId)?.downloadSource;
const downloadOf = (appId: number) => activeDownloadService().getDownloads().find(item => item.game.app_id === appId && !isDownloadHistory(item.snapshot.phase));

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Waits a little for a freeze job: a small game is done at once; a big one is still working when this answers. */
async function briefly(done: Promise<FreezeOutcome>, ms = 10_000): Promise<FreezeOutcome | null> {
  return Promise.race([done, pause(ms).then(() => null)]);
}

const reasonArg = { type: "string", description: "Why, in a few words, for the player (shown in the app when it asks them)." };
const idArg = { type: "number", description: "The game's Steam app_id." };

export const actionTools: McpTool[] = [
  {
    name: "download_game",
    title: "Download a game",
    description: "Download and install a game from the catalog, as the Download button does. A Steam game the player owns, and a free Steam game, are installed by Steam (for a game of another linked account, Game Access first restarts Steam with that account): Steam opens its own install window and the player confirms there (tell them). The player is not asked first: a download only adds a game and Game Access already checks that it fits. If it cannot start (not enough room on the disk, no source, a restriction) this fails with the reason: tell the player in their words. It answers once the download starts; follow it with downloads_list. Check storage_overview first if space may be short.",
    inputSchema: { type: "object", properties: { app_id: idArg, reason: reasonArg }, required: ["app_id"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    run: async args => {
      const appId = appIdOf(args);
      const game = await catalogGame(appId);
      if ((await libraryEntry(appId))?.installed) throw new ToolError(`${game.name} is already installed.`);
      if (downloadOf(appId)) throw new ToolError(`${game.name} is already in the downloads. downloads_list shows how it goes.`);
      logAction(`descargar ${game.name}`);
      await appActions().download(game);
      await pause(1500);
      const started = downloadOf(appId);
      if (!started) {
        const failed = activeDownloadService().getDownloads().find(item => item.game.app_id === appId);
        throw new ToolError(failed?.snapshot.error || `${game.name} did not start downloading. The app shows why in its notice.`);
      }
      const throughSteam = started.snapshot.step?.id === "dialog" || Boolean(digitalDownloadRecord(appId)?.startsWith("steam-depot:"));
      return { app_id: appId, name: game.name, started: true, phase: started.snapshot.phase, status: started.snapshot.statusText ?? null,
        through_steam: throughSteam, say: throughSteam ? "Steam opened its install window: the player chooses the folder and confirms there. downloads_list follows it." : null };
    },
  },
  {
    name: "download_control",
    title: "Pause, resume, retry or cancel a download",
    description: "Control one download in the Download Manager. Cancelling stops it and deletes what it downloaded; on a download that stopped (error, interrupted) it aborts it: what it left to go on from is deleted and its row ends as cancelled. The player is asked first.",
    inputSchema: {
      type: "object",
      properties: { app_id: idArg, action: { type: "string", enum: ["pause", "resume", "retry", "cancel"] }, reason: reasonArg },
      required: ["app_id", "action"], additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true },
    run: async args => {
      const appId = appIdOf(args);
      const action = str(args, "action");
      const service = activeDownloadService();
      const item = service.getDownloads().find(entry => entry.game.app_id === appId);
      if (!item) throw new ToolError(`app_id ${appId} is not in the downloads.`);
      const { game } = item;
      if (action === "pause") await service.pause(game.id);
      else if (action === "resume") await service.resume(game.id);
      else if (action === "retry") await service.retry(game);
      else if (action === "cancel") { await askPlayer(game, "mcpActCancel", str(args, "reason")); await service.cancel(game.id); }
      else throw new ToolError('"action" must be pause, resume, retry or cancel');
      if (action !== "cancel") logAction(`${action} ${game.name}`);
      const now = service.getDownloads().find(entry => entry.game.app_id === appId);
      return { app_id: appId, name: game.name, done: action, phase: now?.snapshot.phase ?? "removed" };
    },
  },
  {
    name: "uninstall_game",
    title: "Uninstall a game",
    description: "Uninstall a game: its folder is deleted and the room comes back. The player is asked to allow it in the app. A Steam game is uninstalled from the disk through Steam and stays in its account's library (installable again). Games from a linked folder are not deleted by Game Access: say so and suggest freezing instead. Frozen games can be uninstalled too.",
    inputSchema: { type: "object", properties: { app_id: idArg, reason: reasonArg }, required: ["app_id"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true },
    run: async args => {
      const appId = appIdOf(args);
      const { entry, game } = await installedGame(appId);
      if (entry.link_kind === "steam") {
        // Steam's game: its files go, it stays in its account's library (the same as the Library Manager's button).
        await askPlayer(game, "mcpActSteamUninstall", str(args, "reason"));
        const result = (await digitalProcessManager.libraryBatch("steam_uninstall", [appId])).results?.[0];
        if (!result?.ok) throw new ToolError(`Uninstalling ${game.name} from Steam failed: ${result?.error || "unknown error"}`);
        await scanLibrary();
        return { app_id: appId, name: game.name, uninstalled: true, still_in_steam_account: true, freed_gb: gb(entry.size_bytes) };
      }
      if (entry.linked) {
        throw new ToolError(`${game.name} is in a folder linked to the library: Game Access does not delete it. The player can remove it from the library in the Library Manager (its files stay).`);
      }
      await askPlayer(game, "mcpActUninstall", str(args, "reason"));
      showNotice({ game: noticeGame(game), tone: "info", title: translate("uninstallDeleting"), text: game.name, progress: null });
      try {
        const { folder } = await digitalCatalogService.uninstall(game);
        showNotice({ game: noticeGame(game), tone: "ok", title: translate("toastGameUninstalled", { name: game.name }), text: folder });
      } catch (failure) {
        const message = failure instanceof Error ? failure.message : String(failure);
        showNotice({ game: noticeGame(game), tone: "error", title: translate("uninstallFailed"), text: message, actions: [{ label: translate("close"), run: () => hideNotice() }] });
        throw new ToolError(`Uninstalling ${game.name} failed: ${message}`);
      }
      await scanLibrary();
      return { app_id: appId, name: game.name, uninstalled: true, freed_gb: gb(entry.frozen && entry.frozen_bytes != null ? entry.frozen_bytes : entry.size_bytes) };
    },
  },
  {
    name: "freeze_game",
    title: "Compress a game",
    description: "Make room without uninstalling: Windows compression, the game stays playable as it is (no question asked). Works in the background: tasks_list follows its progress, app_navigate manage.space or manage.inventory shows it.",
    inputSchema: {
      type: "object",
      properties: { app_id: idArg },
      required: ["app_id"], additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    run: async args => {
      const appId = appIdOf(args);
      const { entry, game } = await installedGame(appId);
      if (entry.frozen) throw new ToolError(`${game.name} is already compressed.`);
      logAction(`comprimir ${game.name}`);
      const job = startFreezeJob(game, "freeze");
      const outcome = await briefly(job.done);
      if (outcome && !outcome.ok) throw new ToolError(`Compressing ${game.name} failed: ${outcome.detail}`);
      if (outcome) await scanLibrary();
      const now = libraryScanState().games.find(row => row.app_id === appId);
      return {
        app_id: appId, name: game.name, finished: Boolean(outcome),
        saved_gb: outcome && now?.original_bytes && now.frozen_bytes != null ? gb(now.original_bytes - now.frozen_bytes) : null,
        note: outcome ? null : "Still working in the background; tasks_list shows its progress.",
      };
    },
  },
  {
    name: "thaw_game",
    title: "Uncompress a game",
    description: "Undo a compression: the game goes back to its full size. Not needed to play: a compressed game plays as it is and a deep-compressed one is uncompressed by Play.",
    inputSchema: { type: "object", properties: { app_id: idArg }, required: ["app_id"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false },
    run: async args => {
      const appId = appIdOf(args);
      const { entry, game } = await installedGame(appId);
      if (!entry.frozen) throw new ToolError(`${game.name} is not compressed.`);
      logAction(`descomprimir ${game.name}`);
      const outcome = await briefly(startFreezeJob(game, "thaw").done);
      if (outcome && !outcome.ok) throw new ToolError(`Uncompressing ${game.name} failed: ${outcome.detail}`);
      if (outcome) await scanLibrary();
      return { app_id: appId, name: game.name, finished: Boolean(outcome), note: outcome ? null : "Still working in the background; tasks_list shows its progress." };
    },
  },
  {
    name: "play_game",
    title: "Play a game",
    description: "Launch an installed game as the Play button does (a deep-compressed one is uncompressed first). Answers once it is launching.",
    inputSchema: { type: "object", properties: { app_id: idArg }, required: ["app_id"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    run: async args => {
      const appId = appIdOf(args);
      const { game } = await installedGame(appId);
      logAction(`jugar ${game.name}`);
      let failure: unknown = null;
      const launching = appActions().play(game).catch(error => { failure = error; });
      await Promise.race([launching, pause(4000)]);
      if (failure) throw new ToolError(`${game.name} did not start: ${failure instanceof Error ? failure.message : String(failure)}`);
      const entry = await libraryEntry(appId);
      return { app_id: appId, name: game.name, launching: true, through_steam: entry?.link_kind === "steam",
        steam_account: entry?.steam_owner ? { name: entry.steam_owner.persona || entry.steam_owner.account, remembered_on_this_pc: entry.steam_owner.remembered } : null };
    },
  },
];
