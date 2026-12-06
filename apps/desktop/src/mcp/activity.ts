/**
 * What the player's own AI is doing right now (Seba, 2026-12-06): every tool call that comes through the MCP door (bridge.ts, the
 * relay of the web AIs) is told here, so the screen can say which command is running. A finished call stays a moment, to be read.
 */
import { useSyncExternalStore } from "react";

export interface McpWork {
  /** The tool's name, as the AI calls it (`library_search`), and its title for the player. */
  name: string;
  title: string;
  /** Calls running at once; 0 while the last one is still being shown after it finished. */
  running: number;
}

/** How long a finished call stays on screen. */
export const MCP_WORK_LINGER_MS = 1600;

let state: McpWork | null = null;
let live = 0;
let hide: number | undefined;
const listeners = new Set<() => void>();
const emit = (next: McpWork | null) => { state = next; listeners.forEach(listener => listener()); };

/** A call begins; the returned function ends it. */
export function beginMcpWork(name: string, title: string): () => void {
  window.clearTimeout(hide);
  live += 1;
  emit({ name, title, running: live });
  return () => {
    live = Math.max(0, live - 1);
    if (live > 0) { emit(state && { ...state, running: live }); return; }
    emit(state && { ...state, running: 0 });
    hide = window.setTimeout(() => emit(null), MCP_WORK_LINGER_MS);
  };
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useMcpWork = (): McpWork | null => useSyncExternalStore(subscribe, () => state, () => state);
