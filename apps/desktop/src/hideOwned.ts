/**
 * The store's "hide what I already have" switch: the store is for discovering, so the player may leave out the games
 * of their library. Remembered between sessions.
 */
import { useSyncExternalStore } from "react";

const KEY = "gameaccess:store-hide-owned";
let on = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } })();
const listeners = new Set<() => void>();

export function setHideOwned(value: boolean): void {
  if (value === on) return;
  on = value;
  try { localStorage.setItem(KEY, value ? "1" : "0"); } catch { /* not saved */ }
  listeners.forEach(listener => listener());
}

export function useHideOwned(): boolean {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => on, () => false);
}
