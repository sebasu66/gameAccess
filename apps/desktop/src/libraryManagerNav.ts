import { setAppScreen } from "./appScreen";
import { isRestricted } from "./accessRole";
import { useSyncExternalStore } from "react";

/** Asks the library to show the Library Manager, on this game's row when given (the processes panel's tasks). */
export const OPEN_LIBRARY_MANAGER_EVENT = "gameaccess:open-library-manager";
/** Asks the library to leave the Library Manager for the games' grid (the frame's Games button). */
export const CLOSE_LIBRARY_MANAGER_EVENT = "gameaccess:close-library-manager";

// With another screen on top the games' panel is not in the page (LibraryRoom), so nobody hears the event: the request
// waits here and the panel takes it when it mounts.
let pending: { appId?: number } | null = null;
export const takePendingManagerOpen = () => { const asked = pending; pending = null; return asked; };

export function openLibraryManager(appId?: number): void {
  // The manager changes things (uninstall, move, compress): with parental control on it is the parent's (accessRole.ts).
  if (isRestricted()) return; // shut for whoever entered without the parent's key
  pending = { appId };
  setAppScreen("games"); // the manager lives in the games' panel: under another screen it is not in the page yet
  window.dispatchEvent(new CustomEvent<{ appId?: number }>(OPEN_LIBRARY_MANAGER_EVENT, { detail: { appId } }));
}

export function closeLibraryManager(): void {
  pending = null;
  window.dispatchEvent(new Event(CLOSE_LIBRARY_MANAGER_EVENT));
}

// Whether the manager is what the games' area shows: the frame's Games and Library Manager buttons light up by it.
let shown = false;
const listeners = new Set<() => void>();
export function setLibraryManagerShown(value: boolean): void {
  if (shown === value) return;
  shown = value;
  listeners.forEach(listener => listener());
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const libraryManagerShown = () => shown;
export const useLibraryManagerShown = () => useSyncExternalStore(subscribe, () => shown, () => shown);
