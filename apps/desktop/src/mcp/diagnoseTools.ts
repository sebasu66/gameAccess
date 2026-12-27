/**
 * «Qué le pasa a Game Access» (Seba, 2026-12-05): so the player's AI can help when something does not work. It gathers, in one
 * answer, what the Activity panel shows (what is running and what failed), the downloads with their errors, the games of the
 * library that have a problem (and why), and the tail of the app's own logs (app, downloads, execution), with paths, links and
 * secrets taken out. It changes nothing.
 */
import { invoke } from "@tauri-apps/api/core";
import { getAccount } from "../account";
import { activitySeverity, activitySnapshot } from "../activity/activity";
import { onTrial } from "../trial";
import { getActivationTier } from "../activation";
import { isDownloadHistory } from "../catalog/DigitalDownloadService";
import { activeDownloadService } from "../downloads/activeService";
import { libraryScanState, scanLibrary } from "../libraryScan";
import { hasTauriRuntime } from "../native";
import { sanitizedRemoteError } from "../narrationLog";
import { num, str, type McpTool } from "./tools";

const AREAS = ["APP", "DOWNLOAD", "EXECUTION"] as const;
/** A log line the AI may read: no links, tokens, passwords or the Windows user's name. */
const clean = (text: string | undefined | null) => (text ? sanitizedRemoteError(text).slice(0, 400) : null);

async function logTail(lines: number, area: string | undefined, onlyProblems: boolean): Promise<string[]> {
  if (!hasTauriRuntime()) return [];
  let all: string[] = [];
  try { all = await invoke<string[]>("read_activity_console"); } catch { return []; }
  return all
    .filter(line => !area || line.startsWith(`[${area}]`))
    .filter(line => !onlyProblems || /\b(ERROR|WARN|FAIL|failed|error|denied|timeout)\b/.test(line))
    .slice(-lines)
    .map(line => clean(line) ?? "");
}

export const diagnoseTools: McpTool[] = [
  {
    name: "diagnose",
    title: "What is going on in Game Access",
    description: "Use it when the player says something does not work (a download that does not move, a game that does not open, an error). One answer with: `app` (plan, signed in, online), `running` (what Game Access is doing now: downloads, freezes, scans), `problems` (what failed or warned recently, as the Activity panel shows), `downloads` (those with a phase or error, with its code), `library` (summary and the games with a problem: state, error, warning, issues and the result of the run check) and `log` (the last lines of the app's logs: app, downloads, execution; paths, links and keys are removed). Pass `app_id` to look at one game only, `log_lines` (default 40, max 200), `log_area` (APP, DOWNLOAD or EXECUTION) and `only_problems` (log lines with errors or warnings only). Read-only. Then explain the cause to the player in plain words and, when it is something the tools can do, offer it (`download_control` to retry or pause a download, `uninstall_game`, …); what only the player can do (a Windows permission, Steam's window) tell them to do on screen.",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        app_id: { type: "number", description: "Only this game: its activity, download, library row and the log lines that mention it." },
        log_lines: { type: "number", description: "How many log lines to include (default 40, 0 to leave the log out, max 200)." },
        log_area: { type: "string", enum: [...AREAS], description: "Only this log." },
        only_problems: { type: "boolean", description: "Only the log lines with errors or warnings." },
      },
    },
    annotations: { readOnlyHint: true },
    run: async args => {
      const appId = num(args, "app_id");
      const logLines = Math.min(200, Math.max(0, Math.round(num(args, "log_lines") ?? 40)));
      const area = str(args, "log_area");
      const only = args.only_problems === true;
      if (!libraryScanState().summary) await scanLibrary().catch(() => undefined);
      const scan = libraryScanState();

      const entries = activitySnapshot().filter(entry => appId === undefined || entry.appId === appId);
      const view = (entry: (typeof entries)[number]) => ({
        title: entry.title, text: clean(entry.text), state: entry.state, severity: activitySeverity(entry), app_id: entry.appId ?? null, game: entry.name ?? null,
        kind: entry.kind ?? null, since: new Date(entry.startedAt).toISOString(), ended: entry.endedAt ? new Date(entry.endedAt).toISOString() : null,
      });
      const running = entries.filter(entry => entry.state === "running").map(view);
      const problems = entries.filter(entry => ["error", "warning"].includes(activitySeverity(entry))).slice(-20).map(view);

      const downloads = activeDownloadService().getDownloads()
        .filter(({ game }) => appId === undefined || game.app_id === appId)
        .filter(({ snapshot }) => !isDownloadHistory(snapshot.phase) || snapshot.error)
        .map(({ game, snapshot }) => ({
          app_id: game.app_id, name: game.name, phase: snapshot.phase, progress: Math.round(snapshot.progress ?? 0),
          status: clean(snapshot.statusText), error: clean(snapshot.error), error_code: snapshot.errorCode ?? null,
        }));

      const flagged = scan.games
        .filter(game => appId === undefined ? Boolean(game.error || game.warning || game.needs_repair || game.issues?.length || game.run_check?.state === "cantRun" || game.unfinished || game.stalled) : game.app_id === appId)
        .slice(0, 25)
        .map(game => ({
          app_id: game.app_id, name: game.name, state: game.state, installed: game.installed, error: clean(game.error), warning: clean(game.warning),
          needs_repair: game.needs_repair, unfinished: game.unfinished ?? false, stalled: game.stalled ?? false,
          issues: (game.issues ?? []).slice(0, 6).map(issue => clean((issue as { message?: string }).message ?? JSON.stringify(issue))),
          run_check: game.run_check ? { state: game.run_check.state, detail: clean(game.run_check.detail), at: game.run_check.at } : null,
        }));

      const log = await logTail(logLines, area, only);
      const named = appId === undefined ? log : log.filter(line => line.includes(String(appId)));
      const account = getAccount();
      const say: string[] = [];
      if (!navigator.onLine) say.push("The PC reports no internet: downloads, the catalog and the account need it.");
      if (scan.error) say.push("The last scan of the library failed.");
      if (!running.length && !problems.length && !downloads.length && !flagged.length) say.push("Nothing is failing right now: ask the player what they see, and look at `log` for older lines.");
      return {
        app: { plan: getActivationTier() === "plus" ? "PLUS" : onTrial() ? "PLUS_TRIAL" : "BASE", signed_in: Boolean(account), online: navigator.onLine, library_scan_error: clean(scan.error) },
        running, problems, downloads,
        library: { summary: scan.summary ?? null, games_with_problems: flagged },
        log: { lines: named, area: area ?? "all", count: named.length },
        say,
      };
    },
  },
];
