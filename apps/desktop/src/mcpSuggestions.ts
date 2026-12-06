/**
 * What the player's own AI (Claude, ChatGPT... through the MCP door) asks Game Access to show, in two places with two
 * different lives (Seba, 2026-12-04):
 * - "search": Explore › Smart search (SmartSearch.tsx). Volatile: it stays until the next search replaces it, whatever
 *   the player navigates to, and goes with the app.
 * - "suggest": Explore › AI suggestions (AiSuggestionStack.tsx). Kept on disk: it survives closing the app, each new
 *   answer is added to the earlier ones (up to MAX_SUGGESTIONS, the oldest leave first) and only the player removes
 *   them, one by one or all.
 */
import { useSyncExternalStore } from "react";
import { queryCatalogCache } from "./catalogCache";
import type { CatalogGame } from "./types";

/** The id a game is kept under: its Steam app id, or its catalog id when it has none. */
export const gameKey = (game: CatalogGame): number => game.app_id ?? game.id;

export type McpShelf = "search" | "suggest";

/** The most suggestions kept: past it the oldest are dropped. */
export const MAX_SUGGESTIONS = 100;
const KEY = "gameaccess:mcp-suggestions";

export interface McpSuggestion {
  game: CatalogGame;
  /** The reason in one or two sentences (the verdict, for a suggestion). */
  why: string;
  /** Only suggestions: the study of the game. */
  pros?: string[];
  cons?: string[];
  critics?: string;
  /** Games the player has that this one is like. */
  similar?: string[];
  /** Only the smart search: how the game meets each thing the player asked for. */
  matches?: McpMatch[];
  /** Only suggestions: the long report the AI wrote (analysis, critics, pictures, videos, links). */
  report?: McpReport;
  /** Only suggestions: when it was added, and whether the player has opened its report yet. */
  at?: number;
  seen?: boolean;
}
/** The report of a suggested game, in the AI's words; every part is optional and is shown only when it came. */
export interface McpReport {
  /** Why it fits this player, from the games they played and liked (paragraphs split by a blank line). */
  analysis?: string;
  /** What critics and players praise and what they criticise, in a few paragraphs each. */
  good?: string;
  bad?: string;
  /** 0-100, and up to five axes of it. */
  affinity?: number;
  axes?: Array<{ label: string; value: number }>;
  /** Names of the games the player has that the analysis leans on. */
  played?: string[];
  /** Co-op notes: what Game Access says and what Co-Optimus says. */
  coop?: string;
  /** Steam picture addresses (the app only loads images from Steam) and links to videos and pages (https). */
  screenshots?: string[];
  videos?: Array<{ title: string; url: string }>;
  links?: Array<{ label: string; url: string }>;
}
export interface McpMatch { label: string; fit: "yes" | "partly" | "no" }
export interface McpSuggestions { reply: string; picks: McpSuggestion[] }

/** What is kept of one suggestion: the game by its id (the catalog gives it back) and the AI's study. */
interface Saved { app_id: number; why: string; pros?: string[]; cons?: string[]; critics?: string; similar?: string[]; report?: McpReport; seen?: boolean; at: number }
interface SavedState { reply: string; entries: Saved[] }

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const emit = () => { for (const listener of listeners) listener(); };

// ---- Smart search: in memory ----
let search: McpSuggestions | null = null;

// ---- AI suggestions: on disk ----
function readSaved(): SavedState {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "null") as SavedState | null;
    if (parsed && Array.isArray(parsed.entries)) return { reply: typeof parsed.reply === "string" ? parsed.reply : "", entries: parsed.entries.filter(entry => Number.isFinite(entry?.app_id)).slice(0, MAX_SUGGESTIONS) };
  } catch { /* damaged or unavailable: starts empty */ }
  return { reply: "", entries: [] };
}
function writeSaved(state: SavedState): void { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* full or unavailable */ } }

let saved: SavedState = { reply: "", entries: [] };
let loaded = false;
const games = new Map<number, CatalogGame>();
let suggest: McpSuggestions = { reply: "", picks: [] };

const derive = (): McpSuggestions => ({
  reply: saved.reply,
  picks: saved.entries.flatMap(entry => { const game = games.get(entry.app_id); return game ? [{ game, why: entry.why, pros: entry.pros, cons: entry.cons, critics: entry.critics, similar: entry.similar, report: entry.report, at: entry.at, seen: entry.seen }] : []; }),
});

/** Reads what was kept and asks the catalog for those games, once. The list fills in when they arrive. */
async function load(): Promise<void> {
  if (loaded) return;
  loaded = true;
  saved = readSaved();
  await fetchGames(saved.entries.map(entry => entry.app_id));
}
async function fetchGames(ids: number[]): Promise<void> {
  const missing = ids.filter(id => !games.has(id));
  if (missing.length) {
    const found = await queryCatalogCache({ app_ids: missing, limit: missing.length }).catch(() => ({ items: [] as CatalogGame[] }));
    for (const game of found.items) games.set(gameKey(game), game);
  }
  suggest = derive();
  emit();
}

/** The games of the suggestions kept (without waiting for the catalog): the AI is told not to repeat them. */
export function savedSuggestionIds(): number[] { return (loaded ? saved : readSaved()).entries.map(entry => entry.app_id); }

/** Adds a new answer in front of the earlier ones; a game suggested again takes its new study and moves to the front. */
export async function addMcpSuggestions(picks: McpSuggestion[], reply: string): Promise<void> {
  await load();
  const fresh: Saved[] = picks.map(pick => ({ app_id: gameKey(pick.game), why: pick.why, pros: pick.pros, cons: pick.cons, critics: pick.critics, similar: pick.similar, report: pick.report, seen: false, at: Date.now() }));
  for (const pick of picks) games.set(gameKey(pick.game), pick.game);
  const again = new Set(fresh.map(entry => entry.app_id));
  saved = { reply, entries: [...fresh, ...saved.entries.filter(entry => !again.has(entry.app_id))].slice(0, MAX_SUGGESTIONS) };
  writeSaved(saved);
  suggest = derive();
  emit();
}

/** The player opened a report: it stops being new. */
export function markMcpSuggestionSeen(appId: number): void {
  if (saved.entries.every(entry => entry.app_id !== appId || entry.seen)) return;
  saved = { ...saved, entries: saved.entries.map(entry => entry.app_id === appId ? { ...entry, seen: true } : entry) };
  writeSaved(saved);
  suggest = derive();
  emit();
}

/** The player removes one suggestion. */
export function removeMcpSuggestion(appId: number): void {
  saved = { ...saved, entries: saved.entries.filter(entry => entry.app_id !== appId) };
  writeSaved(saved);
  suggest = derive();
  emit();
}

export function showMcpSuggestions(shelf: "search", next: McpSuggestions): void { search = next; emit(); }

/** Empties a shelf: the search, or every suggestion kept (the player's "delete all"). */
export function clearMcpSuggestions(shelf: McpShelf): void {
  if (shelf === "search") { if (!search) return; search = null; emit(); return; }
  saved = { reply: "", entries: [] };
  writeSaved(saved);
  suggest = derive();
  emit();
}

export const getMcpSuggestions = (shelf: McpShelf): McpSuggestions | null => shelf === "search" ? search : suggest;
export function useMcpSuggestions(shelf: McpShelf): McpSuggestions | null {
  if (shelf === "suggest") void load();
  return useSyncExternalStore(subscribe, () => getMcpSuggestions(shelf), () => getMcpSuggestions(shelf));
}
