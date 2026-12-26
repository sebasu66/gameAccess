/**
 * What the player's own AI (Claude, ChatGPT... through the MCP door) asks Game Access to show, in two places with two
 * different lives (Seba, 2026-12-04):
 * - "search": Explore › Smart search (SmartSearch.tsx). Volatile: it stays until the next search replaces it, whatever
 *   the player navigates to, and goes with the app.
 * - "suggest": Explore › AI suggestions (AiSuggestionStack.tsx). Kept on disk: it survives closing the app, each new
 *   answer is added to the earlier ones (up to MAX_SUGGESTIONS, the oldest leave first) and only the player removes
 *   them, one by one or all.
 */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useMemo, useSyncExternalStore } from "react";
import { queryCatalogCache } from "./catalogCache";
import { useI18n } from "./i18n";
import { narrate } from "./narrationLog";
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
  /** How the game meets each thing the player asked for or cares about. */
  matches?: McpMatch[];
  /** Only suggestions: the long report the AI wrote (analysis, critics, pictures, videos, links). */
  report?: McpReport;
  /** Only suggestions: when it was added, and whether the player has opened its report yet. */
  at?: number;
  seen?: boolean;
  /** The language of the texts above, and the same answer in the other languages the AI sent it in. */
  language?: string;
  others?: McpVersions;
}
/** What changes with the language: everything the AI wrote about one game. */
export type McpContent = Pick<McpSuggestion, "why" | "pros" | "cons" | "critics" | "similar" | "matches" | "report">;
/** By language ("es", "en"); "" is what was sent without saying one. */
export type McpVersions = Record<string, McpContent>;
/** The report of a suggested game, in the AI's words; every part is optional and is shown only when it came. */
export interface McpReport {
  folio?: import("./mcp/folio").Folio;
  /** The magazine template's sections, filled by the AI. */
  article?: McpArticle;
  /** What critics and players praise and what they criticise, in a few paragraphs each. */
  good?: string;
  bad?: string;
  /** Steam picture addresses (the app only loads images from Steam) and links to videos and pages (https). */
  screenshots?: string[];
  videos?: Array<{ title: string; url: string }>;
  links?: Array<{ label: string; url: string }>;
  /** The narrated video review the AI made, copied into the app's folder (report_videos.rs). */
  videoPath?: string;
}
/** The report's six slides (ReportSlides.tsx), in the AI's words; paragraphs are split by a blank line. game, world and
 *  quotes are from the earlier template: old reports still show them. */
export interface McpArticle {
  headline?: string;
  tagline?: string;
  hook?: string;
  fit?: string;
  yourGames?: McpYourGame[];
  game?: string;
  world?: string;
  gameplay?: string;
  comparisons?: Array<{ game: string; text: string }>;
  practical?: string;
  reception?: string;
  scores?: Array<{ source: string; score: string }>;
  voices?: McpVoice[];
  verdict?: string;
  age?: string;
  quotes?: string[];
  captions?: string[];
}
/** A game of the player's that this one is like, by its AppID, and what the two share: the report draws its icon, name,
 * hours and like. Reports saved before (`game`, `hours`, `liked` written by the AI) keep showing what they wrote. */
export interface McpYourGame { appId?: number; game?: string; hours?: number; liked?: boolean; shares: string }
/** A short phrase from a real review, for or against, and who said it. */
export interface McpVoice { text: string; by?: string; tone: "good" | "bad" }
export interface McpMatch { label: string; fit: "yes" | "partly" | "no" }
export interface McpSuggestions { magazine?: boolean; chosen?: number; reply: string; picks: McpSuggestion[]; language?: string; replies?: Record<string, string> }

/** What is kept of one suggestion: the game by its id (the catalog gives it back) and the AI's study. */
interface Saved { app_id: number; why: string; pros?: string[]; cons?: string[]; critics?: string; similar?: string[]; matches?: McpMatch[]; report?: McpReport; seen?: boolean; at: number; language?: string; others?: McpVersions }
interface SavedState { reply: string; entries: Saved[] }

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const emit = () => { for (const listener of listeners) listener(); };

// ---- Languages ----
type Versioned = McpContent & { language?: string; others?: McpVersions };
const contentOf = ({ why, pros, cons, critics, similar, matches, report }: McpContent): McpContent => ({ why, pros, cons, critics, similar, matches, report });
export const languagesOf = (item: { language?: string; others?: McpVersions }): string[] => [item.language, ...Object.keys(item.others ?? {})].filter((key): key is string => Boolean(key));

/** `next` keeps what `previous` said in the other languages. Without a language it replaces everything, as before. */
function withEarlier<T extends Versioned>(next: T, previous: Versioned | undefined): T {
  if (!next.language || !previous) return next;
  const others: McpVersions = { ...previous.others, [previous.language ?? ""]: contentOf(previous) };
  delete others[next.language];
  return Object.keys(others).length ? { ...next, others } : next;
}

/** The version in the app's language; else the one with no language, the English one, or the one there is. */
function inLanguage<T extends Versioned>(item: T, locale: string): T {
  if (!item.others || item.language === locale) return item;
  const key = [locale, ...(item.language ? ["", "en"] : [])].find(candidate => item.others![candidate]);
  return key == null ? item : { ...item, ...item.others[key], language: key || undefined };
}

/** A shelf as the player reads it: each answer in the app's language, when the AI sent it. */
export function localizeSuggestions(shelf: McpSuggestions, locale: string): McpSuggestions {
  return { ...shelf, reply: shelf.replies?.[locale] ?? shelf.reply, picks: shelf.picks.map(pick => inLanguage(pick, locale)) };
}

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
/** The videos of reports that are gone leave the disk. */
function pruneVideos(): void {
  if (isTauri()) void invoke("report_videos_prune", { keep: saved.entries.flatMap(entry => [entry, ...Object.values(entry.others ?? {})].flatMap(version => version.report?.videoPath ?? [])) }).catch(() => undefined);
}

let saved: SavedState = { reply: "", entries: [] };
let loaded = false;
const games = new Map<number, CatalogGame>();
let suggest: McpSuggestions = { reply: "", picks: [] };

const derive = (): McpSuggestions => ({
  reply: saved.reply,
  picks: saved.entries.flatMap(entry => { const game = games.get(entry.app_id); return game ? [{ game, why: entry.why, pros: entry.pros, cons: entry.cons, critics: entry.critics, similar: entry.similar, matches: entry.matches, report: entry.report, at: entry.at, seen: entry.seen, language: entry.language, others: entry.others }] : []; }),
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
export async function addMcpSuggestions(picks: McpSuggestion[], reply: string, expected?: McpSuggestions): Promise<void> {
  await load();
  if (expected && expected !== search) throw new Error("The player changed their choice.");
  const fresh: Saved[] = picks.map(pick => ({ app_id: gameKey(pick.game), why: pick.why, pros: pick.pros, cons: pick.cons, critics: pick.critics, similar: pick.similar, matches: pick.matches, report: pick.report, seen: false, at: Date.now(), language: pick.language }))
    .map(entry => withEarlier<Saved>(entry, saved.entries.find(earlier => earlier.app_id === entry.app_id)));
  const again = new Set(fresh.map(entry => entry.app_id));
  const next = { reply, entries: [...fresh, ...saved.entries.filter(entry => !again.has(entry.app_id))].slice(0, MAX_SUGGESTIONS) };
  // A failed artwork write must not replace the previous report or claim success.
  if (expected) localStorage.setItem(KEY, JSON.stringify(next));
  else writeSaved(next);
  for (const pick of picks) games.set(gameKey(pick.game), pick.game);
  saved = next;
  pruneVideos();
  suggest = derive();
  emit();
}

/** Brings in a report's video (an https link or a file of this PC) and adds it to the report once it is here. */
export async function attachMcpReportVideo(appId: number, source: string, language?: string): Promise<void> {
  if (!isTauri()) return;
  try {
    const videoPath = await invoke<string>("report_video_import", { source, appId });
    const joined = <T extends McpContent>(version: T): T => ({ ...version, report: { ...version.report, videoPath } });
    // The video belongs to the version it came with, which may no longer be the latest one.
    saved = { ...saved, entries: saved.entries.map(entry => {
      if (entry.app_id !== appId) return entry;
      const other = language && entry.language !== language ? entry.others?.[language] : undefined;
      return other ? { ...entry, others: { ...entry.others, [language!]: joined(other) } } : joined(entry);
    }) };
    writeSaved(saved);
    pruneVideos();
    suggest = derive();
    emit();
  } catch (failure) {
    void narrate(`The video of the report of ${appId} could not be brought in: ${String(failure)}.`, { area: "MCP", level: "WARN" });
  }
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
  pruneVideos();
  suggest = derive();
  emit();
}

export function chooseMagazineGame(id: number): void {
  if (!search?.magazine || !search.picks.some(p => gameKey(p.game) === id)) return;
  search = { ...search, chosen: id };
  emit();
}

/** The same games sent again in another language add that version; anything else replaces the search. */
export function showMcpSuggestions(shelf: "search", next: McpSuggestions): void {
  const earlier = search;
  const same = Boolean(next.language && earlier && !earlier.magazine && !next.magazine && earlier.picks.length === next.picks.length
    && next.picks.every(pick => earlier.picks.some(old => gameKey(old.game) === gameKey(pick.game))));
  if (same && earlier) {
    const replies = { ...earlier.replies, ...(earlier.language ? { [earlier.language]: earlier.reply } : {}), [next.language!]: next.reply };
    search = { ...next, replies, picks: next.picks.map(pick => withEarlier(pick, earlier.picks.find(old => gameKey(old.game) === gameKey(pick.game)))) };
  } else search = next;
  emit();
}

/** The suggestions kept, by name and languages, for the AI to choose what to delete. */
export async function savedSuggestions(): Promise<Array<{ app_id: number; name: string; languages: string[]; game?: CatalogGame }>> {
  await load();
  return saved.entries.map(entry => ({ app_id: entry.app_id, name: games.get(entry.app_id)?.name ?? `#${entry.app_id}`, languages: languagesOf(entry), game: games.get(entry.app_id) }));
}

/** Removes reports, or only their version in one language (the report goes when it was the only one). */
export function removeMcpSuggestions(appIds: number[], language?: string): void {
  const gone = new Set(appIds);
  saved = { ...saved, entries: saved.entries.flatMap(entry => {
    if (!gone.has(entry.app_id)) return [entry];
    if (!language) return [];
    const others = { ...entry.others };
    if (entry.language !== language) {
      delete others[language];
      return [{ ...entry, others: Object.keys(others).length ? others : undefined }];
    }
    const [next, ...rest] = Object.keys(others);
    if (next == null) return [];
    const content = others[next];
    return [{ app_id: entry.app_id, at: entry.at, seen: entry.seen, ...content, language: next || undefined, others: rest.length ? Object.fromEntries(rest.map(key => [key, others[key]])) : undefined }];
  }) };
  writeSaved(saved);
  pruneVideos();
  suggest = derive();
  emit();
}

/** Empties a shelf: the search, or every suggestion kept (the player's "delete all"). */
export function clearMcpSuggestions(shelf: McpShelf): void {
  if (shelf === "search") { if (!search) return; search = null; emit(); return; }
  saved = { reply: "", entries: [] };
  writeSaved(saved);
  pruneVideos();
  suggest = derive();
  emit();
}

export const getMcpSuggestions = (shelf: McpShelf): McpSuggestions | null => shelf === "search" ? search : suggest;
export function useMcpSuggestions(shelf: McpShelf): McpSuggestions | null {
  if (shelf === "suggest") void load();
  const kept = useSyncExternalStore(subscribe, () => getMcpSuggestions(shelf), () => getMcpSuggestions(shelf));
  const { locale } = useI18n();
  return useMemo(() => kept && localizeSuggestions(kept, locale), [kept, locale]);
}
