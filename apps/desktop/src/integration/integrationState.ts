/**
 * The initial setup of Game Access (the first section of its page, IntegrationCard.tsx): whether the Steam accounts were ever
 * synced and the games of this PC ever searched. While one is missing, that section beats and says "start here" (Seba, 2026-12-07);
 * "do not remind me" turns the beat off without marking anything as done. Kept on this PC.
 */
import { useSyncExternalStore } from "react";

export const SETUP_KEY = "gameaccess:setup:v1";
export type SetupPart = "steam" | "games" | "dismissed";
export type SetupMarks = Partial<Record<SetupPart, string>>;
export const SETUP_STEPS = ["steam", "games", "move", "done"] as const;
export type SetupStep = typeof SETUP_STEPS[number];

function read(): SetupMarks {
  try { const saved = JSON.parse(localStorage.getItem(SETUP_KEY) || "{}"); return saved && typeof saved === "object" ? saved as SetupMarks : {}; } catch { return {}; }
}

let marks: SetupMarks | null = null;
let step: SetupStep = "steam";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const emit = () => listeners.forEach(listener => listener());

export const getSetupMarks = (): SetupMarks => (marks ??= read());
export const useSetupMarks = (): SetupMarks => useSyncExternalStore(subscribe, getSetupMarks, getSetupMarks);
export const setupPending = (current: SetupMarks): boolean => !current.dismissed && !(current.steam && current.games);

export function markSetup(part: SetupPart): void {
  if (getSetupMarks()[part]) return;
  marks = { ...getSetupMarks(), [part]: new Date().toISOString() };
  try { localStorage.setItem(SETUP_KEY, JSON.stringify(marks)); } catch { /* it reminds again next time */ }
  emit();
}

export function resetSetup(): void {
  marks = {}; step = "steam";
  try { localStorage.removeItem(SETUP_KEY); } catch { /* nothing was kept */ }
  emit();
}

export const getSetupStep = () => step;
export const useSetupStep = (): SetupStep => useSyncExternalStore(subscribe, getSetupStep, getSetupStep);
export function showSetupStep(next: SetupStep): void { step = next; emit(); }
