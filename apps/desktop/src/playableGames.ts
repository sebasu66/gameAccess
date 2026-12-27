/**
 * «Jugar» es para jugar (Seba, 2026-11-30): sus vistas —grilla, Mazos, Colmena y colecciones— muestran solo lo que está
 * en el disco. Lo que no está instalado se ve, y se instala, desde el gestor de librería.
 */
import type { LibraryGame } from "./catalog/DigitalProcessManager";
import { gameStateManager } from "./GameStateManager";
import type { ManagedDownloadStatus } from "./downloadTypes";
import type { CatalogGame } from "./types";

/** Una carpeta que cuenta como instalada: también la puesta a mano con otro nombre y la comprimida. */
export const isInstalledEntry = (entry: LibraryGame | undefined): boolean => Boolean(entry && (entry.installed || entry.misnamed || entry.frozen));

/** Los juegos instalados, según el estado de sus descargas o la biblioteca leída del disco. */
export function playableGames(games: readonly CatalogGame[], downloads: Record<number, ManagedDownloadStatus>, entries: readonly LibraryGame[]): CatalogGame[] {
  const onDisk = new Set(entries.filter(isInstalledEntry).map(entry => entry.app_id));
  return games.filter(game => {
    const state = gameStateManager.resolve((game.app_id ? downloads[game.app_id] : undefined) ?? downloads[game.id]);
    return state.installed || state.prepared || (game.app_id != null && onDisk.has(game.app_id));
  });
}
