import TasteProfileScreen from "./TasteProfileScreen";
import { GaStage } from "./components/ga/Stage";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { House } from "lucide-react";
import AiReports from "./AiReports";
import { setAppScreen, useAppScreen } from "./appScreen";
import { useNews } from "./centralDialog/useAnnouncements";
import { GaIconButton } from "./components/ga/Buttons";
import { featureArt } from "./components/ga/featureArt";
import GaScreen from "./components/ga/Screen";
import GameAccessHub from "./GameAccessHub";
import { useI18n } from "./i18n";
import { showGameAccessCard } from "./navigation/gameAccessCard";
import { useNavigationSelection } from "./navigation/navigationSelection";
import NewsPanel from "./NewsPanel";
import SmartSearch from "./SmartSearch";
import { OPEN_RELEASE_NOTES_EVENT, takePendingReleaseNotes, useReleaseHistory } from "./releaseNotes";
import type { CatalogGame } from "./types";
import "./home-screen.css";

/** "Good morning / afternoon / evening" by the hour. */
const greetingKey = (hour = new Date().getHours()) => hour >= 6 && hour < 13 ? "homeMorning" : hour >= 13 && hour < 20 ? "homeAfternoon" : "homeEvening";

interface HomeProps { games: CatalogGame[]; onOpenGame: (game: CatalogGame) => void; preferences: Record<number, 1 | -1>; onPreference: (gameId: number, value: 1 | -1) => void }

/**
 * Home (docs/GUI_DESIGN.md §0b): Game Access's information center, and the Explore sections that still live here (AI
 * suggestions, the taste profile and new games).
 */
function Home({ games, onOpenGame, preferences, onPreference }: HomeProps) {
  const { t, locale } = useI18n();
  const history = useReleaseHistory(locale);
  const selection = useNavigationSelection();
  const openGame = (game: CatalogGame) => { setAppScreen("games"); onOpenGame(game); };
  useEffect(() => {
    if (!history.length) return;
    const show = () => { if (takePendingReleaseNotes()) showGameAccessCard("news"); };
    show();
    window.addEventListener(OPEN_RELEASE_NOTES_EVENT, show);
    return () => window.removeEventListener(OPEN_RELEASE_NOTES_EVENT, show);
  }, [history]);
  // The new shell's Catalog › AI suggestions and Catalog › New games are drawn here until they get screens of their own.
  if (selection.homeMode === "explore") return <GaScreen id="ga-home" mode="home" title={t(greetingKey())} subtitle={t("homeSubtitle")} className="ga-home-screen">
    <div className="ga-home-content ga-stack ga-stack-lg">
      {selection.explore === "smartSearch" ? <GaStage><SmartSearch onOpenGame={openGame} preferences={preferences} onPreference={onPreference} /></GaStage> : null}
      {selection.explore === "aiSuggestions" ? <GaStage><AiReports onOpenGame={openGame} preferences={preferences} onPreference={onPreference} /></GaStage> : null}
      {selection.explore === "tasteProfile" ? <TasteProfileScreen /> : null}
      {selection.explore === "newGames" ? <section className="ga-home-card" aria-labelledby="ga-home-news-title">
        <h3 id="ga-home-news-title" className="ga-home-card-title">{t("navNewGames")}</h3>
        <NewsPanel games={games} onOpenGame={openGame} downloadsOnly />
      </section> : null}
    </div>
  </GaScreen>;
  // Game Access es una sola página: su centro de información (GameAccessHub.tsx).
  return <GaScreen id="ga-home" mode="home" title={t(greetingKey())} subtitle={t("homeSubtitle")} className="ga-home-screen">
    <div className="ga-home-content ga-stack ga-stack-lg"><GameAccessHub games={games} /></div>
  </GaScreen>;
}

/** The frame's Home button, with the unread news count, and the Home screen while it is the mode. */
export default function HomeScreen({ dockTarget = null, games, onOpenGame, preferences, onPreference }: HomeProps & { dockTarget?: HTMLElement | null }) {
  const { t } = useI18n();
  const screen = useAppScreen();
  const { unread } = useNews();
  const button = <GaIconButton className="ga-home-fab" icon={<House size={20} aria-hidden="true" />} label={t("screenHome")} badge={unread || undefined} pressed={screen === "home"} onClick={() => setAppScreen("home")} />;
  return <>
    {dockTarget ? createPortal(button, dockTarget) : button}
    {screen === "home" ? <Home games={games} onOpenGame={onOpenGame} preferences={preferences} onPreference={onPreference} /> : null}
  </>;
}
