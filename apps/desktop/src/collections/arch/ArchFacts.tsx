import { useI18n } from "../../i18n";
import { gameMatchesLibraryFeature } from "../../libraryCapabilities";
import { useLibraryEntry } from "../../libraryScan";
import { isInstalledEntry } from "../../playableGames";
import { ago } from "../../relativeTime";
import { loadPlaytime } from "../../steamPlaytime";
import type { CatalogGame } from "../../types";

const MODES = [["single_player", "modeSingle"], ["local_coop", "modeCoopLocal"], ["online_coop", "modeCoopOnline"]] as const;

/** Lo que conviene saber de la figura señalada: si está instalado, cuándo se jugó por última vez y cómo se juega. */
export default function ArchFacts({ game }: { game: CatalogGame }) {
  const { t, localeTag } = useI18n();
  const entry = useLibraryEntry(game.app_id ?? undefined);
  // La última partida: la que anotó Game Access o, si no hay, la que trae Steam (en segundos).
  const steam = game.app_id ? loadPlaytime()[game.app_id]?.last_played : 0;
  const since = ago(entry?.last_played || (steam ? new Date(steam * 1000).toISOString() : undefined), localeTag);
  const modes: string[] = MODES.filter(([feature]) => gameMatchesLibraryFeature(game, feature)).map(([, label]) => t(label));
  // Cooperativo a secas: el catálogo no dice si es local o en línea.
  if (gameMatchesLibraryFeature(game, "coop") && !gameMatchesLibraryFeature(game, "local_coop") && !gameMatchesLibraryFeature(game, "online_coop")) modes.push(t("modeCoop"));
  return <span className="ga-arch-facts">
    <span>{isInstalledEntry(entry) ? t("colArchInstalled") : t("detailEdNotInstalled")}</span>
    {since ? <span>{t("detailLastPlayed", { when: since })}</span> : null}
    {modes.map(mode => <span key={mode}>{mode}</span>)}
  </span>;
}
