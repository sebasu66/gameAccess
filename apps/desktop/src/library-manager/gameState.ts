/**
 * What a game of the library is, as the Library Manager counts it (its filter chips). Shared with the player's AI
 * (mcp/navigationTools.ts), so "are there broken games?" is answered with the same rules the screen uses.
 */
import type { LibraryGame } from "../catalog/DigitalProcessManager";

export const hasError = (game: LibraryGame) => (!game.unfinished || Boolean(game.stalled)) && game.issues.some(issue => issue.code === "error");
export const isUnfinished = (game: LibraryGame) => Boolean(game.partial) || (Boolean(game.transfer_bytes) && !game.transfer_active);
export const needsFix = (game: LibraryGame) => !game.standard && !game.partial && !game.linked && !game.unfinished && !isUnfinished(game);

/**
 * Why Game Access cannot put a game right by itself and needs the player (Seba, 2026-12-10;
 * docs/FALLAS_DE_LA_BIBLIOTECA.md), checked **from the most serious to the finest**: are its files there, is there
 * only one folder, did it install, is there a program to open it with. Null for a game that is fine, still downloading
 * or that "Fix" can sort out.
 */
export type HelpKind = "gone" | "unknown" | "duplicate" | "failed" | "noExe";
export function helpKind(game: LibraryGame): HelpKind | null {
  const has = (code: string) => game.issues.some(issue => issue.code === code);
  const onItsWay = Boolean(game.transfer_active || game.queued || game.partial || (game.unfinished && !game.stalled) || game.frozen === "deep");
  if (!onItsWay && has("missing_link") && game.link_kind !== "steam") return "gone";
  if (!onItsWay && has("bad_name")) return "unknown";
  if (has("duplicate_folder")) return "duplicate";
  if (onItsWay) return null;
  if (hasError(game)) return "failed";
  return has("blocked") ? "noExe" : null;
}

/** A folder still downloading, unpacking or being prepared that the player has not put in the library yet. */
export const isArriving = (game: LibraryGame, inLibrary: ReadonlySet<number>) =>
  (isUnfinished(game) || Boolean(game.partial) || ["downloading", "installing", "preparing"].includes(game.state))
  && !(game.app_id != null && inLibrary.has(game.app_id));

/** The games the manager lists: a download on its way is the Download Manager's until it is installed. */
export const managerListed = (games: LibraryGame[], downloading: ReadonlySet<number>, inLibrary: ReadonlySet<number>) =>
  games.filter(game => !isArriving(game, inLibrary) && !(game.app_id != null && downloading.has(game.app_id)));
