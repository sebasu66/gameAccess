import { digitalProcessManager } from "./catalog/DigitalProcessManager";
import { translate } from "./i18n";
import { notify } from "./toasts";
import type { CatalogGame } from "./types";

/** "Open folder": it opens or it says why not. A button never stays silent (Seba, 2026-12-10). */
export function openGameFolder(game: CatalogGame, which?: string): Promise<void> {
  return digitalProcessManager.openFolder(game, which).then(() => undefined, failure => {
    notify(`${translate("openFolderFailed")}: ${failure instanceof Error ? failure.message : String(failure)}`, { tone: "error" });
  });
}
