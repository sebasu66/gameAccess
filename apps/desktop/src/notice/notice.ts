import { useSyncExternalStore } from "react";
import { type ActivityCategory, recordActivity, type ActivitySeverity, type ActivityState } from "../activity/activity";

/**
 * The app's single notice (docs/GUI_DESIGN.md §4.9): results, steps and simple confirmations, bottom right.
 * There is only one at a time; a new one replaces the content of the visible one instead of stacking.
 * A good result without its own buttons closes itself after 8 s (Seba, 2026-10-31: 3 s went by before it could be
 * read; 5 to 10 s); an error never closes by itself.
 * Long blocking work (updates, catalog database, plugin) stays in the central dialog.
 * Every notice but a question also leaves its entry in the activity history (activity/activity.ts, §4.9).
 */
export type NoticeTone = "ok" | "info" | "frost" | "danger" | "error";
export type NoticeActionKind = "primary" | "secondary" | "danger" | "frost";
export interface NoticeAction { label: string; kind?: NoticeActionKind; run: () => void; /** Its tooltip. */ title?: string; /** Only says "seen": it asks for nothing. */ ack?: boolean }
export type NoticeStepState = "pending" | "running" | "done" | "failed";
export interface NoticeStep { label: string; state: NoticeStepState }
export interface NoticeGame { name: string; image?: string | null; appId?: number | null }
/** A folded section under the text: `load` gives its text the first time it is opened (a log, for instance). */
export interface NoticeDetails { label: string; load: () => Promise<string> }
export interface Notice {
  id: number;
  title: string;
  text?: string;
  tone: NoticeTone;
  game?: NoticeGame;
  actions: NoticeAction[];
  /** Closes itself after NOTICE_TIMER_MS (paused while the pointer is over it). */
  timer: boolean;
  steps?: NoticeStep[];
  details?: NoticeDetails;
  /** 0..1 for a known progress, null for work whose length is unknown; undefined hides the bar. */
  progress?: number | null;
  /** Called once when this notice leaves the screen (closed, timed out or replaced). */
  onDismiss?: () => void;
  /** Its entry in the activity history: a process gives its key (one entry that changes state); false leaves none. */
  activity?: { key?: string; state?: ActivityState; severity?: ActivitySeverity; news?: string; kind?: string; category?: ActivityCategory; merge?: "replace"; title?: string; text?: string } | false;
  /** A question waiting for an answer (confirmNotice): no history entry, what follows the answer has its own. */
  question?: boolean;
  /** The key of its history entry, so the toasts do not tell it a second time while it is on screen. */
  entry?: string;
}
export type NoticeInput = Omit<Notice, "id" | "actions" | "timer" | "entry"> & { actions?: NoticeAction[]; timer?: boolean };
export type NoticeActivity = Notice["activity"];

/** How long a good result stays: the countdown circle's animation in notice.css (ga-notice-timer) lasts this. */
export const NOTICE_TIMER_MS = 8000;
const listeners = new Set<() => void>();
let current: Notice | null = null;
let nextId = 1;
let pendingConfirm: ((ok: boolean) => void) | null = null;

const emit = () => listeners.forEach(listener => listener());

function settle(previous: Notice | null) {
  if (pendingConfirm) { const resolve = pendingConfirm; pendingConfirm = null; resolve(false); }
  previous?.onDismiss?.();
}

/** Shows a notice, replacing the visible one. Without own buttons, a good result gets the timer. */
export function showNotice(input: NoticeInput): number {
  const previous = current;
  const actions = input.actions ?? [];
  const working = Boolean(input.steps?.length) || input.progress !== undefined;
  const timer = input.timer ?? (!actions.length && !working && input.tone !== "error");
  // A notice that replaces the last of its kind leaves the key to the history.
  const entry = input.question || input.activity === false ? undefined : input.activity?.key ?? (input.activity?.merge ? undefined : `card:${Date.now()}:${nextId}`);
  current = { ...input, id: nextId++, actions, timer, entry };
  if (!input.question && input.activity !== false) {
    const state: ActivityState = input.activity?.state ?? (input.tone === "error" ? "failed" : working ? "running" : input.tone === "ok" || input.tone === "frost" ? "done" : "info");
    // A notice may word its history entry apart from itself (a short title for every notice of its kind).
    recordActivity({ key: entry, title: input.activity?.title ?? input.title, text: input.activity?.text ?? input.text, tone: input.tone, state,
      news: input.activity?.news, kind: input.activity?.kind, category: input.activity?.category, severity: input.activity?.severity, merge: input.activity?.merge, appId: input.game?.appId ?? undefined, name: input.game?.name, image: input.game?.image });
  }
  settle(previous);
  emit();
  return current.id;
}

/**
 * A notice that only tells something: the toasts at the top right already say it from the history, so it draws no card
 * of its own. What asks for an answer, shows progress, steps or a log, or leaves no history, does.
 */
export function toldByToasts(notice: Notice): boolean {
  if (notice.question || notice.steps?.length || notice.progress !== undefined || notice.details || notice.activity === false) return false;
  return Boolean(notice.activity?.news) || notice.actions.every(action => action.ack);
}

/** Changes the visible notice if it is still the one with this id. */
export function updateNotice(id: number, patch: Partial<Omit<Notice, "id">>): void {
  if (!current || current.id !== id) return;
  current = { ...current, ...patch };
  emit();
}

/** Closes the visible notice (or only the one with this id). */
export function hideNotice(id?: number): void {
  if (!current || (id !== undefined && current.id !== id)) return;
  const previous = current;
  current = null;
  settle(previous);
  emit();
}

export function getNotice(): Notice | null {
  return current;
}

export function useNotice(): Notice | null {
  return useSyncExternalStore(subscribe, getNotice, getNotice);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Asks in the notice itself: Cancel + the action. Resolves false if cancelled, replaced or closed. */
export function confirmNotice(input: { game?: NoticeGame; title: string; text?: string; confirmLabel: string; cancelLabel: string; kind?: "danger" | "frost" | "primary" }): Promise<boolean> {
  return new Promise(resolve => {
    let id = 0;
    const answer = (ok: boolean) => {
      if (pendingConfirm !== resolver) return;
      pendingConfirm = null;
      resolve(ok);
      // Answered either way, the question leaves: whoever asked shows what follows, if anything does.
      hideNotice(id);
    };
    id = showNotice({
      game: input.game, title: input.title, text: input.text, tone: input.kind === "frost" ? "frost" : input.kind === "primary" ? "info" : "danger", timer: false, question: true,
      actions: [{ label: input.cancelLabel, kind: "secondary", run: () => answer(false) }, { label: input.confirmLabel, kind: input.kind ?? "danger", run: () => answer(true) }],
    });
    const resolver = (ok: boolean) => resolve(ok);
    pendingConfirm = resolver;
  });
}

/** A notice that walks through steps; the caller marks each one and ends with a result. */
export function runSteps(input: { game?: NoticeGame; title: string; text?: string; steps: string[]; tone?: NoticeTone }) {
  let steps: NoticeStep[] = input.steps.map(label => ({ label, state: "pending" }));
  // One history entry for the whole walk: the result changes it instead of adding another.
  const key = `steps:${nextId}`;
  const id = showNotice({ game: input.game, title: input.title, text: input.text, tone: input.tone ?? "info", steps, progress: 0, activity: { key } });
  const progress = () => steps.filter(step => step.state === "done").length / Math.max(1, steps.length);
  return {
    id,
    set(index: number, state: NoticeStepState) {
      steps = steps.map((step, i) => (i === index ? { ...step, state } : step));
      updateNotice(id, { steps, progress: progress() });
    },
    /** Ends well: same notice, result text and the timer (or the given buttons). */
    succeed(result: { title: string; text?: string; actions?: NoticeAction[] }) {
      if (current?.id !== id) return;
      showNotice({ game: input.game, tone: "ok", ...result, timer: true, activity: { key } });
    },
    /** Ends with an error: it stays until the player closes it. */
    fail(result: { title: string; text?: string; actions: NoticeAction[] }) {
      if (current?.id !== id) return;
      showNotice({ game: input.game, tone: "error", ...result, timer: false, activity: { key } });
    },
  };
}
