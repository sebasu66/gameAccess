/**
 * What the player's own AI is doing right now (Seba, 2026-12-06): every tool call that comes through the MCP door (bridge.ts, the
 * relay of the web AIs) is told here, so the screen can say which command is running (McpWorking.tsx). A finished call stays a
 * moment, to be read.
 */
import { useSyncExternalStore } from "react";

/** What the AI's last call is doing: running, waiting for the player to allow it, finished well or failed; then it rests before it goes. */
export type McpPhase = "running" | "waiting" | "ok" | "error" | "idle";

export interface McpWork {
  /** The tool's name, as the AI calls it (`library_search`), and its title. */
  name: string;
  title: string;
  phase: McpPhase;
  /** Calls running at once (0 once they all ended). */
  running: number;
}

/** How long a finished call stays on screen: an error stays longer, to be read. Then the companion sleeps this long before it goes. */
export const MCP_WORK_LINGER_MS = { ok: 2200, error: 4200 } as const;
export const MCP_SLEEP_MS = 6000;

let state: McpWork | null = null;
let live = 0;
let asking = 0;
let failed = false;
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
export function beginMcpWork(name: string, title: string): (ok: boolean) => void {
  clearTimeout(hide);
  live += 1;
  if (live === 1) failed = false;
  emit({ name, title, phase: phaseNow(), running: live });
  tell("start");
  return ok => {
    live = Math.max(0, live - 1);
    if (!ok) failed = true;
    if (live > 0) { emit(state && { ...state, phase: phaseNow(), running: live }); return; }
    const phase: McpPhase = failed ? "error" : "ok";
    emit(state && { ...state, phase, running: 0 });
    tell(phase);
    hide = setTimeout(() => {
      emit(state && { ...state, phase: "idle" });
      hide = setTimeout(() => emit(null), MCP_SLEEP_MS);
    }, MCP_WORK_LINGER_MS[phase]);
  };
}

/** The call is stopped while the player is asked to allow it (confirm.ts); the returned function ends the wait. */
export function waitingForPlayer(): () => void {
  asking += 1;
  if (state && live > 0) { emit({ ...state, phase: "waiting" }); tell("waiting"); }
  return () => { asking = Math.max(0, asking - 1); if (state && live > 0) emit({ ...state, phase: phaseNow() }); };
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useMcpWork = (): McpWork | null => useSyncExternalStore(subscribe, () => state, () => state);
