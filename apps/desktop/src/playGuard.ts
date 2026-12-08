/**
 * Antes de abrir un juego: si no está instalado no se intenta (Seba, 2026-11-30). Sin esto, pedir «Jugar» sobre uno
 * que no está terminaba en el diálogo de errores de arranque, con arreglos para algo que ni siquiera existe en el disco.
 */
import { digitalCatalogService } from "./catalog/DigitalCatalog";
import { digitalDownloadService, isDownloadHistory } from "./catalog/DigitalDownloadService";
import { translate } from "./i18n";
import { libraryScanState } from "./libraryScan";
import { narrate } from "./narrationLog";
import { hideNotice, showNotice } from "./notice/notice";
import { noticeGame } from "./notice/noticeGame";
import type { CatalogGame } from "./types";

export type PlayReadiness = "ready" | "installing" | "missing";

/**
 * «missing» solo cuando el lanzador dice que no está instalado y la biblioteca leída tampoco lo tiene: si no se puede
 * saber, se deja intentar, que el arranque tiene sus propios controles.
 */
export async function playReadiness(game: CatalogGame): Promise<PlayReadiness> {
  const ids = [game.id, game.app_id ?? game.id];
  try {
    if ((await digitalCatalogService.getStatus(game)).installed) return "ready";
  } catch (error) {
    void narrate(`Could not check whether '${game.name}' is installed before playing: ${error instanceof Error ? error.message : String(error)}.`, { area: "LIBRARY", level: "WARN" });
    return "ready";
  }
  if (libraryScanState().games.some(entry => entry.app_id != null && ids.includes(entry.app_id) && entry.installed)) return "ready";
  return digitalDownloadService.getDownloads().some(({ snapshot }) => ids.includes(snapshot.gameId) && !isDownloadHistory(snapshot.phase)) ? "installing" : "missing";
}

/** Dice por qué no se puede jugar todavía; `openCard` lleva a la ficha, que es donde se instala. */
export function tellCannotPlay(game: CatalogGame, readiness: Exclude<PlayReadiness, "ready">, openCard: () => void): void {
  void narrate(`Play requested for '${game.name}' (AppID ${game.app_id ?? game.id}) but it is ${readiness === "installing" ? "still being installed" : "not installed"}: nothing was started.`, { area: "LIBRARY" });
  const installing = readiness === "installing";
  showNotice({
    game: noticeGame(game), tone: "info", timer: installing,
    title: translate(installing ? "playInstallingTitle" : "playMissingTitle", { name: game.name }),
    text: translate(installing ? "playInstallingText" : "playMissingText"),
    actions: installing ? [] : [
      { label: translate("close"), kind: "secondary", run: () => hideNotice() },
      { label: translate("playOpenCard"), kind: "primary", run: () => { hideNotice(); openCard(); } },
    ],
  });
}
