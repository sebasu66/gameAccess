import { History, Monitor, User, Users } from "lucide-react";
import { useI18n } from "../../i18n";
import { gameMatchesLibraryFeature } from "../../libraryCapabilities";
import { useLibraryEntry } from "../../libraryScan";
import { isInstalledEntry } from "../../playableGames";
import { ago } from "../../relativeTime";
import { loadPlaytime } from "../../steamPlaytime";
import type { CatalogGame } from "../../types";

// Los mismos íconos que las etiquetas de modo de la ficha del juego.
const MODES = [["single_player", "modeSingle", User], ["local_coop", "modeCoopLocal", Monitor], ["online_coop", "modeCoopOnline", Users]] as const;

/** Lo que conviene saber de la figura señalada: si está instalado, cuándo se jugó por última vez y cómo se juega. */
export default function ArchFacts({ game }: { game: CatalogGame }) {
  const { t, localeTag } = useI18n();
  const entry = useLibraryEntry(game.app_id ?? undefined);
  // La última partida: la que anotó Game Access o, si no hay, la que trae Steam (en segundos).
  const steam = game.app_id ? loadPlaytime()[game.app_id]?.last_played : 0;
  const since = ago(entry?.last_played || (steam ? new Date(steam * 1000).toISOString() : undefined), localeTag);
  const modes = MODES.filter(([feature]) => gameMatchesLibraryFeature(game, feature)).map(([, label, Icon]) => ({ label: t(label), Icon }));
  // Cooperativo a secas: el catálogo no dice si es local o en línea.
  if (gameMatchesLibraryFeature(game, "coop") && !gameMatchesLibraryFeature(game, "local_coop") && !gameMatchesLibraryFeature(game, "online_coop")) modes.push({ label: t("modeCoop"), Icon: Users });
  const installed = isInstalledEntry(entry);
  return <span className="ga-arch-facts">
    <span className="ga-arch-state"><i className="ga-arch-dot" data-on={installed || undefined} aria-hidden="true" />{installed ? t("colArchInstalled") : t("detailEdNotInstalled")}</span>
    {since ? <span className="ga-arch-since"><History aria-hidden="true" /><span>{t("detailLastPlayed", { when: since })}</span></span> : null}
    {modes.length ? <span className="ga-arch-modes">{modes.map(({ label, Icon }) => <span key={label} className="ga-arch-mode"><Icon aria-hidden="true" />{label}</span>)}</span> : null}
  </span>;
}
