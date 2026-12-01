/**
 * Qué ficha del centro de información de Game Access está abierta (GameAccessHub.tsx). Los accesos de otras partes —la
 * campana, la chapa del plan, un candado de PLUS— piden su ficha acá; la pantalla la abre encima.
 */
import { useSyncExternalStore } from "react";
import { selectNavigationSection } from "./navigationSelection";

export const GAME_ACCESS_CARDS = ["faq", "news", "support", "account", "plan", "help"] as const;
export type GameAccessCard = (typeof GAME_ACCESS_CARDS)[number];

/** La sección del árbol de cada ficha: con ella la barra sabe que se está en Game Access. */
const SECTION: Record<GameAccessCard, string> = { faq: "support", news: "news", support: "support", account: "subscription", plan: "subscription", help: "support" };

let open: GameAccessCard | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const current = () => open;

/** Abre una ficha (y deja la navegación en Game Access), o cierra la abierta con `null`. */
export function showGameAccessCard(card: GameAccessCard | null): void {
  if (card) selectNavigationSection("gameAccess", SECTION[card]);
  if (open === card) return;
  open = card;
  listeners.forEach(listener => listener());
}

export const useGameAccessCard = () => useSyncExternalStore(subscribe, current, current);
