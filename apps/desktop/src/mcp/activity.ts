/**
 * What the player's own AI is doing right now (Seba, 2026-12-06): every tool call that comes through the MCP door (bridge.ts, the
 * relay of the web AIs) is told here, so the screen can say which command is running (McpWorking.tsx). Calls take an instant,
 * so what the screen shows has its own times (Seba, 2026-12-07): a call is seen for a while, and between the calls of one job
 * the companion keeps working. None of this delays the answer to the AI.
 */
import { useSyncExternalStore } from "react";

/** What the AI's last call is doing: running, waiting for the player to allow it, finished well or failed; then, between the
 * calls of a job, still working; and without more of them it rests before it goes. */
export type McpPhase = "running" | "waiting" | "ok" | "error" | "working" | "idle";

/** One call of the job, as the companion lists it. */
export interface McpCall { id: number; name: string; title: string; status: "running" | "ok" | "error" }
/** How many of the job's last calls it lists. */
export const MCP_CALLS_SHOWN = 4;

export interface McpWork {
  /** The tool's name, as the AI calls it (`library_search`), and its title. */
  name: string;
  title: string;
  /** Which AI is working, as it named itself when it connected. */
  ai?: string;
  phase: McpPhase;
  /** Calls running at once (0 once they all ended). */
  running: number;
  /** The last calls of the job, oldest first. */
  calls: McpCall[];
}

/** The least a call is shown running, however fast it was. */
export const MCP_MIN_RUNNING_MS = 2500;
/** How long a finished call stays on screen: an error stays longer, to be read. */
export const MCP_WORK_LINGER_MS = { ok: 2200, error: 4200 } as const;
/** Without a new call, how long after the last one it still counts as working; then it rests this long before it goes. */
export const MCP_WORKING_MS = 30_000;
export const MCP_SLEEP_MS = 15_000;

let state: McpWork | null = null;
let live = 0;
let asking = 0;
let failed = false;
let since = 0;
let nextCall = 0;
let hide: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
/** What happens, told as it happens (the companion's sounds and voice, buddyVoice.ts): a call starts, waits for the player, or all of them end. */
export type McpEvent = "start" | "waiting" | "ok" | "error";
const watchers = new Set<(event: McpEvent, work: McpWork) => void>();
export function watchMcpWork(watcher: (event: McpEvent, work: McpWork) => void): () => void { watchers.add(watcher); return () => { watchers.delete(watcher); }; }
const tell = (event: McpEvent) => { if (state) watchers.forEach(watcher => watcher(event, state as McpWork)); };
const emit = (next: McpWork | null) => { state = next; listeners.forEach(listener => listener()); };
const phaseNow = (): McpPhase => asking > 0 ? "waiting" : "running";

/** A call begins; the returned function ends it (`false`: it failed). */
export function beginMcpWork(name: string, title: string, ai?: string): (ok: boolean) => void {
  clearTimeout(hide);
  live += 1;
  since = Date.now();
  if (live === 1) failed = false;
  const id = ++nextCall;
  const calls = [...(state?.calls ?? []), { id, name, title, status: "running" as const }].slice(-MCP_CALLS_SHOWN);
  emit({ name, title, ai, phase: phaseNow(), running: live, calls });
  tell("start");
  return ok => {
    live = Math.max(0, live - 1);
    if (!ok) failed = true;
    // Its own mark is told at once; the companion's gesture takes its time.
    const done = state?.calls.map(call => call.id === id ? { ...call, status: ok ? "ok" as const : "error" as const } : call) ?? [];
    if (live > 0) { emit(state && { ...state, phase: phaseNow(), running: live, calls: done }); return; }
    emit(state && { ...state, running: 0, calls: done });
    const phase = failed ? "error" : "ok";
    const left = since + MCP_MIN_RUNNING_MS - Date.now();
    if (left > 0) hide = setTimeout(() => finish(phase, MCP_MIN_RUNNING_MS), left);
    else finish(phase, Date.now() - since);
  };
}

/** Every call ended: says how, keeps working for a while, rests and goes. `shownFor` is what the last call already took of it. */
function finish(phase: "ok" | "error", shownFor: number) {
  emit(state && { ...state, phase, running: 0 });
  tell(phase);
  const linger = MCP_WORK_LINGER_MS[phase];
  hide = setTimeout(() => {
    emit(state && { ...state, phase: "working" });
    hide = setTimeout(() => {
      emit(state && { ...state, phase: "idle" });
      hide = setTimeout(() => emit(null), MCP_SLEEP_MS);
    }, Math.max(0, MCP_WORKING_MS - linger - Math.min(shownFor, MCP_MIN_RUNNING_MS)));
  }, linger);
}

/** The call is stopped while the player is asked to allow it (confirm.ts); the returned function ends the wait. */
export function waitingForPlayer(): () => void {
  asking += 1;
  if (state && live > 0) { emit({ ...state, phase: "waiting" }); tell("waiting"); }
  return () => { asking = Math.max(0, asking - 1); if (state && live > 0) emit({ ...state, phase: phaseNow() }); };
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useMcpWork = (): McpWork | null => useSyncExternalStore(subscribe, () => state, () => state);
