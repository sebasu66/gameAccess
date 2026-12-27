/**
 * Moving games between disks and following the long jobs (compress, uncompress, move). They are the app's own jobs
 * (freezeJobs.ts), so the player sees the same bar in Manager › Space or the game's row, and can cancel them there.
 */
import { isRestricted } from "../accessRole";
import type { LibraryDrive } from "../catalog/DigitalProcessManager";
import { cancelFreezeJob, freezeConsoleState, freezeJob, recentFreezeResults, startFreezeJob } from "../freezeJobs";
import { driveOf, loadDrives, movableToDrive } from "../library-manager/libraryDrives";
import { libraryScanState, scanLibrary } from "../libraryScan";
import type { CatalogGame } from "../types";
import { askPlayer, logAction } from "./confirm";
import { gb, num, str, ToolError, type McpTool } from "./tools";

/** The disks as Manager › Space shows them. */
export const diskView = (drive: LibraryDrive) => ({
  drive: drive.letter, label: drive.name || null, kind: drive.kind ?? "unknown", external: Boolean(drive.external),
  free_gb: gb(drive.free_bytes), total_gb: gb(drive.total_bytes),
  installs_games: Boolean(drive.roles?.install ?? drive.enabled), holds_downloads: Boolean(drive.roles?.download),
  library_games: drive.games, too_full: Boolean(drive.too_full), next_install: Boolean(drive.install), next_download: Boolean(drive.temporary),
});

const appIdOf = (args: Record<string, unknown>): number => {
  const appId = num(args, "app_id");
  if (appId == null) throw new ToolError('"app_id" is needed (from library_list).');
  return appId;
};

/** Room already promised to the moves waiting or going to that disk. */
const promisedBytes = (letter: string) => freezeConsoleState().jobs.filter(job => !job.outcome && job.drive?.letter === letter)
  .reduce((sum, job) => sum + (libraryScanState().games.find(game => game.app_id === job.appId)?.size_bytes ?? 0), 0);

export const diskTools: McpTool[] = [
  {
    name: "move_game",
    title: "Move a game to another disk",
    description: "Moves a library game to another disk, as Manager › Space does (copied, checked, then the original removed). The player is asked to allow it in the app. Only Game Access's own games that are whole and not compressed can move (thaw_game first), to a disk that installs games (storage_overview lists them) with room. Works in the background, one job at a time (more wait their turn): follow it with tasks_list, show it with app_navigate manage.space.",
    inputSchema: {
      type: "object",
      properties: {
        app_id: { type: "number", description: "The game's Steam app_id." },
        drive: { type: "string", description: "Destination disk letter, like \"D:\"." },
        reason: { type: "string", description: "Why, in a few words, shown to the player when asked." },
      },
      required: ["app_id", "drive"], additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    run: async args => {
      if (isRestricted()) throw new ToolError("Parental control: the parent has to enter their key in Game Access.", "parental_lock");
      const appId = appIdOf(args);
      const letter = `${(str(args, "drive") ?? "").slice(0, 1).toUpperCase()}:`;
      if (freezeJob(appId)) throw new ToolError("Game Access is already working on this game. tasks_list shows it.", "busy");
      await scanLibrary();
      const entry = libraryScanState().games.find(game => game.app_id === appId);
      if (!entry?.installed) throw new ToolError(`app_id ${appId} is not installed. library_list shows what is.`, "not_installed");
      const name = entry.name.replace(/_/g, " ");
      if (entry.frozen) throw new ToolError(`${name} is compressed: uncompress it first (thaw_game), then move it.`, "compressed");
      if (!movableToDrive(entry)) throw new ToolError(`${name} cannot change disk: only Game Access's own, whole games can (not Steam's or linked folders).`, "not_movable");
      const drives = await loadDrives();
      const drive = drives.find(item => item.letter === letter);
      const options = drives.filter(item => (item.roles?.install ?? item.enabled) && item.letter !== driveOf(entry.folder)).map(item => item.letter);
      if (!drive || !options.includes(letter)) throw new ToolError(`${name} cannot go to ${letter}. Disks it can go to: ${options.join(", ") || "none"}.`, "bad_drive");
      const size = entry.size_bytes ?? 0;
      const free = drive.free_bytes - promisedBytes(letter);
      if (size >= free) throw new ToolError(`Not enough room on ${letter}: the game takes ${gb(size)} GB and ${gb(Math.max(0, free))} GB are free.`, "no_room");
      const game = { id: appId, app_id: appId, name } as CatalogGame;
      await askPlayer(game, "mcpActMove", str(args, "reason"), "primary", { drive: letter });
      const job = startFreezeJob(game, "move", { drive: { folder: drive.folder, letter } });
      void job.done.then(() => { void loadDrives().catch(() => undefined); });
      return { app_id: appId, name, from: driveOf(entry.folder), to: letter, size_gb: gb(size), started: !job.queued, queued: Boolean(job.queued) };
    },
  },
  {
    name: "tasks_list",
    title: "Compressions and moves",
    description: "The long jobs: compressing, uncompressing and moving games. What is working (percent and bytes), what waits its turn, and the latest finished ones with their result. Downloads are in downloads_list.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async () => {
      const state = freezeConsoleState();
      return {
        paused_while_playing: state.paused,
        active: state.jobs.filter(job => !job.outcome).map(job => ({
          app_id: job.appId, name: job.name, task: job.mode, to_drive: job.drive?.letter ?? null,
          status: job.cancelling ? "cancelling" : job.queued ? "queued" : "working",
          percent: job.queued ? 0 : Math.round(job.progress?.percent ?? 0),
          done_gb: gb(job.progress?.done_bytes), total_gb: gb(job.progress?.total_bytes),
          running_seconds: job.queued || !job.startedAt ? null : Math.round((Date.now() - job.startedAt) / 1000),
        })),
        finished: recentFreezeResults(),
      };
    },
  },
  {
    name: "task_cancel",
    title: "Cancel a compression or a move",
    description: "Stops a job of tasks_list: one waiting leaves the queue; one working puts the game back as it was.",
    inputSchema: { type: "object", properties: { app_id: { type: "number" } }, required: ["app_id"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false },
    run: async args => {
      const appId = appIdOf(args);
      const job = freezeJob(appId);
      if (!job) throw new ToolError("Nothing is working on that game. tasks_list shows the jobs.", "no_task");
      logAction(`cancelar ${job.mode} ${job.name}`);
      const queued = Boolean(job.queued);
      cancelFreezeJob(appId);
      return { app_id: appId, name: job.name, task: job.mode, status: queued ? "removed_from_queue" : "cancelling" };
    },
  },
];
