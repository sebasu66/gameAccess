import { Wand2 } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { GaGhost } from "./components/ga/Ghost";
import { SAMPLE_GAMES } from "./sampleGames";
import { GameAnswer, GameFacts, useGameFacts, useSampleFacts, type Facts } from "./components/ga/GameFacts";
import PageHead from "./components/ga/PageHead";
import { AiConnectText } from "./components/ga/AiConnectText";
import { rememberTasteGame } from "./tasteProfile";
import { gsap, motionOk } from "./motion/gsap";
import { useI18n } from "./i18n";
import { GaButton } from "./components/ga/Buttons";
import { chooseMagazineGame, gameKey, useMcpSuggestions, type McpSuggestion } from "./mcpSuggestions";
import SteamCover from "./SteamCover";
import type { CatalogGame } from "./types";
import { PageGrid } from "./components/ga/PageGrid";
import "./components/ga/page-backdrop.css";
import "./smart-search.css";

type PanelData = Facts & { rate: { like?: 1 | -1; onRate?: (value: 1 | -1) => void } };

/** One result takes the room of two cards: the game's card on the left and, beside it, the panel of glass of the card's side menu. */
function ResultLayout({ art, name, year, panel, onOpen, choice }: { choice?: ReactNode; art: ReactNode; name: string; year?: string; panel: PanelData; onOpen?: () => void }) {
  const { t } = useI18n();
  const { rate, ...facts } = panel;
  return <li className="ga-smart-result">
    <div className="library-room-card-shell">
      <button type="button" className="library-room-card ga-smart-card" aria-label={t("selectGameAria", { name })} onClick={onOpen}>
        <span className="library-room-card-art"><span className="library-room-card-cover-base">{art}</span></span>
      </button>
      <div className="ga-card-caption"><span>{name}</span>{year ? <small>{year}</small> : null}</div>
    </div>
    <div className="ga-smart-panel">
      <GameFacts {...facts} />
      <div className="ga-smart-rate"><GameAnswer like={rate.like} onRate={rate.onRate} onOpen={onOpen} />{choice}</div>
    </div>
  </li>;
}

/**
 * The game's card (the cover, as in the store's grid: faded until the pointer is on it, then it lifts and the light crosses it) and,
 * beside it, what the AI found: how it meets each request, how it plays and one line of critics. The card opens the detail.
 */
function ResultCard({ pick, onOpenGame, preference, onRate }: { pick: McpSuggestion; onOpenGame: (game: CatalogGame) => void; preference?: 1 | -1; onRate: (game: CatalogGame, value: 1 | -1) => void }) {
  const { game } = pick;
  const search = useMcpSuggestions("search");
  const { t } = useI18n();
  const chosen = search?.chosen === gameKey(game);
  const choice = search?.magazine ? <GaButton variant={chosen ? "primary" : "secondary"} aria-pressed={chosen}
    onClick={() => chooseMagazineGame(gameKey(game))}>{t(chosen ? "folioChosen" : "folioChoose")}</GaButton> : null;
  const factsOf = useGameFacts();
  return <ResultLayout choice={choice} art={<SteamCover game={game} />} name={game.name} year={game.release_date?.match(/\d{4}/)?.[0]} onOpen={() => onOpenGame(game)}
    panel={{ ...factsOf(game, pick), why: pick.why, rate: { like: preference, onRate: value => onRate(game, value) } }} />;
}

/** What a result will look like, shown as the real one with made-up content, out of focus (components/ga/Ghost.tsx): the same card and panel, no game in it. */
function ResultGhost({ cover, name }: { cover: string; name: string }) {
  const { t } = useI18n();
  const facts = useSampleFacts();
  return <ResultLayout art={<span className="ga-sample-cover-wrap"><img className="ga-sample-cover" src={cover} alt="" /><span className="ga-sample-tag">{t("smartSampleTag")}</span></span>} name={name} year={t("smartGhostYear")}
    panel={{ ...facts, why: t("smartGhostWhy"), rate: {} }} />;
}

/**
 * Explorar › Búsqueda inteligente (Seba, 2026-12-04): where the games the player's own AI found are shown, as a grid of
 * results (a card each, with which of the requests it meets). The answer is volatile: it stays until the next search
 * and goes with the app (mcpSuggestions.ts). Each new answer comes in with a staggered rise.
 */
export default function SmartSearch({ onOpenGame, preferences, onPreference }: { onOpenGame: (game: CatalogGame) => void; preferences: Record<number, 1 | -1>; onPreference: (gameId: number, value: 1 | -1) => void }) {
  const { t } = useI18n();
  const answer = useMcpSuggestions("search");
  const grid = useRef<HTMLUListElement>(null);
  const picks = answer?.picks ?? [];
  const signature = picks.map(pick => gameKey(pick.game)).join("|");
  useLayoutEffect(() => {
    const cards = grid.current ? Array.from(grid.current.children) : [];
    if (!cards.length || !motionOk()) return;
    const tween = gsap.fromTo(cards, { y: 28, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.6, ease: "power3.out", stagger: 0.06, clearProps: "transform,opacity" });
    return () => { tween.kill(); gsap.set(cards, { clearProps: "transform,opacity" }); };
  }, [signature]);
  const rate = (game: CatalogGame, value: 1 | -1) => { rememberTasteGame(game); onPreference(game.id, value); };
  return <section className="ga-smart ga-page-backdrop" aria-labelledby="ga-smart-search-title">
    <PageGrid />
    <PageHead id="ga-smart-search-title" art={<Wand2 size={40} aria-hidden="true" />} title={t("smartSearchTitle")} lead={answer?.magazine ? t(answer.chosen ? "folioWaiting" : "folioPick") : answer?.reply || t("smartSearchIntro")}
      actions={picks.length ? <span className="ga-hint">{t("smartSearchCount", { count: picks.length })}</span> : null} />
    {picks.length ? <ul ref={grid} className="ga-smart-grid">{picks.map(pick => <ResultCard key={gameKey(pick.game)} pick={pick} onOpenGame={onOpenGame} preference={preferences[pick.game.id]} onRate={rate} />)}</ul> : <>
      <p className="ga-hint"><AiConnectText textKey="smartSearchEmpty" /></p>
      <GaGhost className="ga-smart-samples"><ul className="ga-smart-grid">{SAMPLE_GAMES.map(sample => <ResultGhost key={sample.name} cover={sample.cover} name={sample.name} />)}</ul></GaGhost>
    </>}
  </section>;
}
