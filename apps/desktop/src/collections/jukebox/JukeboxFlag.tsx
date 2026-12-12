import { useEffect, useMemo } from "react";
import { Mouse } from "lucide-react";
import { useI18n } from "../../i18n";
import { scanLibrary, useLibraryScan } from "../../libraryScan";
import type { CatalogGame } from "../../types";

/**
 * La «banderita» de la esquina (Seba, 2026-12-10): con el dial plegado es lo único que queda del selector de géneros.
 * Acercar el puntero lo vuelve a abrir. Abajo del nombre del género dice cuántos de sus juegos están instalados, y un
 * mouse con la rueda en movimiento avisa que se puede tocar.
 */
export default function JukeboxFlag({ games, onHover, onLeave, onOpen }: { games: readonly CatalogGame[]; onHover: () => void; onLeave: () => void; onOpen: () => void }) {
  const { t } = useI18n();
  const scan = useLibraryScan();
  useEffect(() => { if (!scan.summary) void scanLibrary(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const here = useMemo(() => new Set(scan.games.filter(item => item.installed).map(item => item.app_id)), [scan.games]);
  const installed = games.filter(game => game.app_id != null && here.has(game.app_id)).length;

  return <>
    <button type="button" className="ga-juke-flag" tabIndex={-1} aria-label={t("colJukeFlagOpen")} onPointerMove={onHover} onPointerLeave={onLeave} onClick={onOpen} />
    <div className="ga-juke-count">
      <p><b>{installed}</b>{t("colJukeInstalled", { total: games.length })}</p>
    </div>
    <Mouse className="ga-juke-hint" aria-hidden="true" />
  </>;
}
