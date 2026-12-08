import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { recordActivity } from "./activity/activity";
import { setAppScreen } from "./appScreen";
import { translate } from "./i18n";
import { hasTauriRuntime } from "./native";

/**
 * What changed in each version, for Game Access > News. The notes ship inside the app (`public/changelog.json`), so
 * they always match the version that runs, also without internet.
 */
export const CHANGE_KINDS = ["new", "improved", "fixed"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];
type Localized = { es?: string; en?: string };
export interface ReleaseEntry { version: string; date?: string; summary?: Localized; changes: (Localized & { kind?: ChangeKind })[] }
export interface ReleaseNotes { version: string; date?: string; summary?: string; groups: { kind: ChangeKind; items: string[] }[] }

function compareVersions(a: string, b: string): number {
  const left = a.split(".").map(Number), right = b.split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] || 0) - (right[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

/**
 * The history up to the installed version, newest first (a newer entry is never shown). Outside the app (version
 * 0.0.0, the browser preview) all of it. Each version's changes come grouped by kind.
 */
export function historyFor(data: unknown, version: string, locale: string): ReleaseNotes[] {
  const list = (data as { versions?: unknown })?.versions;
  if (!Array.isArray(list)) return [];
  const lang = locale === "es" ? "es" : "en";
  const pick = (text?: Localized) => (text?.[lang] || text?.es || text?.en || "").trim();
  const kindOf = (kind?: ChangeKind): ChangeKind => kind && CHANGE_KINDS.includes(kind) ? kind : "improved";
  return list.filter((item): item is ReleaseEntry => !!item && typeof item.version === "string" && Array.isArray(item.changes))
    .filter(item => version === "0.0.0" || compareVersions(item.version, version) <= 0)
    .sort((a, b) => compareVersions(b.version, a.version))
    .map(entry => ({
      version: entry.version, date: entry.date, summary: pick(entry.summary) || undefined,
      groups: CHANGE_KINDS.map(kind => ({ kind, items: entry.changes.filter(change => kindOf(change.kind) === kind).map(pick).filter(Boolean) })).filter(group => group.items.length),
    }))
    .filter(notes => notes.groups.length);
}

const VERSION_KEY = "gameaccess:app-version";
/** Opens the news (HomeScreen.tsx). Home may not be drawn yet: it asks when it is. */
export const OPEN_RELEASE_NOTES_EVENT = "gameaccess:open-release-notes";
let pendingNotes = false;

export function openReleaseNotes(): void {
  pendingNotes = true;
  setAppScreen("home");
  window.dispatchEvent(new Event(OPEN_RELEASE_NOTES_EVENT));
}

export function takePendingReleaseNotes(): boolean {
  const pending = pendingNotes;
  pendingNotes = false;
  return pending;
}

/** Tells the Activity panel that the app was updated, once per version. A new install has nothing to tell. */
export function noteAppVersion(version: string, now = Date.now()): void {
  try {
    const last = localStorage.getItem(VERSION_KEY);
    if (last === version) return;
    localStorage.setItem(VERSION_KEY, version);
    if (last) recordActivity({ key: `app:${version}`, kind: "app", category: "app", title: translate("activityAppUpdated", { version }), tone: "ok", state: "done" }, now);
  } catch { /* storage may be blocked */ }
}

/** The start of the app: compares the running version with the one seen last. */
export function trackAppVersion(): void {
  if (hasTauriRuntime()) void getVersion().then(version => noteAppVersion(version)).catch(() => undefined);
}

export function useReleaseHistory(locale: string): ReleaseNotes[] {
  const [history, setHistory] = useState<ReleaseNotes[]>([]);
  useEffect(() => {
    let alive = true;
    const version = hasTauriRuntime() ? getVersion().catch(() => "0.0.0") : Promise.resolve("0.0.0");
    void Promise.all([fetch("/changelog.json", { cache: "no-store" }).then(response => response.ok ? response.json() : null).catch(() => null), version])
      .then(([data, current]) => { if (alive) setHistory(historyFor(data, current, locale)); });
    return () => { alive = false; };
  }, [locale]);
  return history;
}
