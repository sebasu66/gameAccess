/**
 * How a game can be played, from what the catalog knows (not from the AI's memory): alone, co-op, online, local, split
 * screen, MMO, PvP, each with its player limit when there is one. Used by every card that tells about a game.
 */
import type { CatalogGame } from "./types";

export type PlayModeKey = "single" | "coop" | "online" | "local" | "split" | "mmo" | "pvp";
export interface PlayMode { key: PlayModeKey; players: number | null }

export function playModes(game: CatalogGame): PlayMode[] {
  const modes: PlayMode[] = [];
  const push = (key: PlayModeKey, players: number | null = null) => { if (!modes.some(mode => mode.key === key)) modes.push({ key, players: players && players > 1 ? players : null }); };
  if (game.single_player) push("single");
  if (game.coop) push("coop", game.max_players ?? null);
  if (game.online_coop || (game.multiplayer && (game.online_players_max ?? 0) > 1)) push("online", game.online_players_max ?? null);
  if (game.local_coop || (game.local_players_max ?? 0) > 1) push("local", game.local_players_max ?? null);
  if (game.shared_split_screen) push("split");
  if (game.mmo) push("mmo");
  if (game.pvp) push("pvp");
  return modes;
}
