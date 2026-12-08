/** Whether the component showcase is open (Showcase.tsx): set by its button in Settings › Appearance and by the player's AI. */
import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const showcaseIsOpen = () => open;
export const useShowcaseOpen = () => useSyncExternalStore(subscribe, showcaseIsOpen, showcaseIsOpen);

export function setShowcaseOpen(next: boolean): void {
  open = next;
  listeners.forEach(listener => listener());
}
