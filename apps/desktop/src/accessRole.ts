import { useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { hasTauriRuntime } from "./native";

/**
 * The parent's key (admin_key.rs) is the one password of parental control (Seba, 2026-12-05). Parental control is all PLUS
 * (the child's account with its time limits, and the adult-games filter) and is on once PLUS and a key exist. From then on
 * Game Access opens only with the key (ParentGate.tsx); the child enters, without a key, only through their own Windows
 * account, where the games can be played but the parental control page, Settings and the library manager stay shut.
 */
export interface AdminKeyState { enabled: boolean; length: number }

let key: AdminKeyState = { enabled: false, length: 0 };
let asking: Array<(ok: boolean) => void> | null = null;
/** A verification answered that PLUS is not active (ended, revoked or only the base plan): the key is dormant. It is
 *  not set by a failed connection, and not stored: every start verifies again. */
let plusLapsed = false;
/** Days left of the grace given while PLUS could not be checked (the server unreachable); null when there is none running. */
let plusGraceDays: number | null = null;
/** The parent typed the key in this run of the app: the restricted places are open until they lock again. */
let parentIn = false;
/** This run is the child's own Windows account: it enters with no key and stays restricted (kid_mode.rs). */
let childSession = false;
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const isPlusLapsed = () => plusLapsed;
/** Parental control is on: a key exists and PLUS runs (with PLUS ended it is dormant, as everything about the children). */
export const parentalControlOn = () => key.enabled && !plusLapsed;
/** Whoever has the app now may only play: control is on and the parent has not typed the key in this run. */
export const isRestricted = () => parentalControlOn() && !parentIn;
export const useRestricted = (): boolean => useSyncExternalStore(subscribe, isRestricted, isRestricted);
export const isChildSession = () => childSession;
export function setChildSession(next: boolean) { if (childSession !== next) { childSession = next; emit(); } }
/** Parental control is on and this is not the child's account: the app opens only with the parent's key (ParentGate.tsx). */
export const needsParentKey = () => parentalControlOn() && !parentIn && !childSession;
export const useNeedsParentKey = (): boolean => useSyncExternalStore(subscribe, needsParentKey, needsParentKey);
/** The parent who has just set the key is in (the dialog is not asked for what they just did). */
export function enterAsParent() { if (!parentIn) { parentIn = true; emit(); } }
/** The parent locks again (the key is asked for the next time). */
export function lockAsParent() { if (parentIn) { parentIn = false; emit(); } }
export const getPlusGraceDays = () => plusGraceDays;
export const usePlusGraceDays = (): number | null => useSyncExternalStore(subscribe, getPlusGraceDays, getPlusGraceDays);
export function setPlusGraceDays(days: number | null) {
  if (plusGraceDays === days) return;
  plusGraceDays = days;
  emit();
}
export const usePlusLapsed = (): boolean => useSyncExternalStore(subscribe, isPlusLapsed, isPlusLapsed);
export const getAdminKey = () => key;
export const isAskingForKey = () => asking !== null;
export const useAdminKey = (): AdminKeyState => useSyncExternalStore(subscribe, getAdminKey, getAdminKey);
export const useKeyRequest = (): boolean => useSyncExternalStore(subscribe, isAskingForKey, isAskingForKey);

/** PLUS ended (or came back). While it is off, the parent's key asks for nothing: parental control opens as in the
 *  base mode. The key stays stored, asleep: it works again by itself with PLUS. */
export function setPlusLapsed(next: boolean) {
  if (plusLapsed === next) return;
  plusLapsed = next;
  // A dialog that was waiting for the key lets the parent in: there is nothing to protect.
  if (next && asking) { const waiting = asking; asking = null; emit(); for (const resolve of waiting) resolve(true); return; }
  emit();
}

/** Reads whether a key is set (and how long it is). Without Tauri there is none. */
export async function loadAdminKey(): Promise<AdminKeyState> {
  const next = hasTauriRuntime() ? await invoke<AdminKeyState>("admin_key_state") : { enabled: false, length: 0 };
  setAdminKey(next);
  return next;
}

export function setAdminKey(next: AdminKeyState) {
  key = next;
  emit();
}

/** In the dev browser (no Tauri, so no stored key) the dialog can be tried with this example key. */
export const DEV_DEMO_KEY = "perro";

/** Whether what was typed is the parent's key. */
export async function checkAdminKey(attempt: string): Promise<boolean> {
  if (!hasTauriRuntime()) return import.meta.env.DEV && attempt.trim().toLowerCase() === DEV_DEMO_KEY;
  try { return await invoke<boolean>("admin_key_check", { attempt }); } catch { return false; }
}

/**
 * Before opening parental control: true at once without a key (or with PLUS ended); otherwise the key dialog opens and
 * this waits: true once the key is typed, false when the dialog is closed.
 */
export function requestParentKey(): Promise<boolean> {
  if (!key.enabled || plusLapsed || parentIn) return Promise.resolve(true);
  return new Promise(resolve => {
    if (asking) asking.push(resolve);
    else { asking = [resolve]; emit(); }
  });
}

/** The key dialog closed: with the key (`true`) or without it. */
export function settleKeyRequest(ok: boolean) {
  const waiting = asking ?? [];
  asking = null;
  if (ok) parentIn = true;
  emit();
  for (const resolve of waiting) resolve(ok);
}

export function resetAccessRoleForTests() {
  key = { enabled: false, length: 0 }; asking = null; parentIn = false; plusLapsed = false; plusGraceDays = null; emit();
}

/** Dev only: `gaKeyDemo()` in the browser console opens the key dialog with the example key (perro). */
if (import.meta.env.DEV && typeof window !== "undefined") {
  (window as unknown as { gaKeyDemo: () => Promise<boolean> }).gaKeyDemo = () => {
    setAdminKey({ enabled: true, length: DEV_DEMO_KEY.length });
    return requestParentKey();
  };
}
