/**
 * What a game of the library is, as the Library Manager counts it (its filter chips). Shared with the player's AI
 * (mcp/navigationTools.ts), so "are there broken games?" is answered with the same rules the screen uses.
 */
import type { LibraryGame } from "../catalog/DigitalProcessManager";

export const hasError = (game: LibraryGame) => (!game.unfinished || Boolean(game.stalled)) && game.issues.some(issue => issue.code === "error");
export const isUnfinished = (game: LibraryGame) => Boolean(game.partial) || (Boolean(game.transfer_bytes) && !game.transfer_active);
export const needsFix = (game: LibraryGame) => !game.standard && !game.partial && !game.linked && !game.unfinished && !isUnfinished(game);

/** A folder still downloading, unpacking or being prepared that the player has not put in the library yet. */
export const isArriving = (game: LibraryGame, inLibrary: ReadonlySet<number>) =>
  (isUnfinished(game) || Boolean(game.partial) || ["downloading", "installing", "preparing"].includes(game.state))
  && !(game.app_id != null && inLibrary.has(game.app_id));

/** The games the manager lists: a download on its way is the Download Manager's until it is installed. */
export const managerListed = (games: LibraryGame[], downloading: ReadonlySet<number>, inLibrary: ReadonlySet<number>) =>
  games.filter(game => !isArriving(game, inLibrary) && !(game.app_id != null && downloading.has(game.app_id)));
