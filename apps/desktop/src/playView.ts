/**
 * Play's order and its favourites filter (the controls beside the search). Kept here and not inside LibraryRoom so
 * they can also be changed from outside it (the player's AI), and survive leaving the games screen.
 */
import { useSyncExternalStore } from "react";
import type { LibraryOrder } from "./librarySections";

let view: { order: LibraryOrder; favoritesOnly: boolean } = { order: "last-played", favoritesOnly: false };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getPlayView = () => view;
export const usePlayView = () => useSyncExternalStore(subscribe, getPlayView, getPlayView);
export function setPlayView(next: Partial<typeof view>): void {
  view = { ...view, ...next };
  listeners.forEach(listener => listener());
}
export const setPlayOrder = (order: LibraryOrder) => setPlayView({ order });
export const setPlayFavoritesOnly = (favoritesOnly: boolean) => setPlayView({ favoritesOnly });
