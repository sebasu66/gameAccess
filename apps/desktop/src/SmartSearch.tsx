import { Sparkles, ThumbsDown, ThumbsUp, Wand2 } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { GaBlueprint, GaBlueprintBox, GaBlueprintLines, GaBlueprintPills } from "./components/ga/Blueprint";
import { GaButton } from "./components/ga/Buttons";
import { rememberTasteGame } from "./tasteProfile";
import { GaTags, type GaTagItem } from "./components/ga/Tags";
import { playModes } from "./gameModes";
import { gsap, motionOk } from "./motion/gsap";
import { useI18n } from "./i18n";
import { gameKey, useMcpSuggestions, type McpSuggestion } from "./mcpSuggestions";
import SteamCover from "./SteamCover";
import type { CatalogGame } from "./types";
import "./smart-search.css";

const FIT_TONE = { yes: "ok", partly: "part", no: "no" } as const;

/**
 * One result takes the room of two cards: the game's card (the cover, as in the store's grid: faded until the pointer
 * is on it, then it lifts and the light crosses it) and, beside it, the panel of glass of the card's side menu with
 * what the AI found: how it meets each request, how it plays and one line of critics. The card opens the detail.
 */
function ResultCard({ pick, onOpenGame, preference, onRate }: { pick: McpSuggestion; onOpenGame: (game: CatalogGame) => void; preference?: 1 | -1; onRate: (game: CatalogGame, value: 1 | -1) => void }) {
  const { t } = useI18n();
  const { game } = pick;
  // The AI's line of critics already carries the numbers: the score alone is only shown when there is no such line.
  const score = pick.critics ? null : game.steam_review_score;
  const matches: GaTagItem[] = (pick.matches ?? []).map(match => ({ key: match.label, label: match.label, tone: FIT_TONE[match.fit] }));
  const modes: GaTagItem[] = playModes(game).map(mode => ({ key: mode.key, label: mode.players ? `${t(`playMode_${mode.key}`)} · ${t("playModeUpTo", { count: mode.players })}` : t(`playMode_${mode.key}`) }));
  const year = game.release_date?.match(/\d{4}/)?.[0];
  return <li className="ga-smart-result">
    <div className="library-room-card-shell">
      <button type="button" className="library-room-card ga-smart-card" aria-label={t("selectGameAria", { name: game.name })} onClick={() => onOpenGame(game)}>
        <span className="library-room-card-art"><span className="library-room-card-cover-base"><SteamCover game={game} /></span></span>
      </button>
      <div className="ga-card-caption"><span>{game.name}</span>{year ? <small>{year}</small> : null}</div>
    </div>
    <div className="ga-smart-panel">
      {score ? <span className="ga-smart-score">{t("aiStudyScore", { score })}</span> : null}
      {pick.why ? <p className="ga-smart-why">{pick.why}</p> : null}
      <GaTags items={matches} label={t("smartSearchMatches")} />
      <GaTags items={modes} label={t("aiStudyModes")} />
      {pick.critics ? <p className="ga-smart-critics">{pick.critics}</p> : null}
      {pick.similar?.length ? <p className="ga-smart-similar"><Sparkles size={14} aria-hidden="true" />{t("aiStudySimilar", { names: pick.similar.join(", ") })}</p> : null}
      <div className="ga-smart-rate">
        <GaButton variant={preference === 1 ? "primary" : "secondary"} aria-pressed={preference === 1} icon={<ThumbsUp size={16} aria-hidden="true" />} title={t("discoverLike", { name: game.name })} onClick={() => onRate(game, 1)}>{t("uiMeGusta")}</GaButton>
        <GaButton variant={preference === -1 ? "danger" : "secondary"} aria-pressed={preference === -1} icon={<ThumbsDown size={16} aria-hidden="true" />} title={t("discoverDislike", { name: game.name })} onClick={() => onRate(game, -1)}>{t("uiNoMeGusta")}</GaButton>
      </div>
    </div>
  </li>;
}

/** What a result will look like, drawn as an outline: the card's cover on the left and, beside it, what the AI says. */
function ResultBlueprint() {
  const { t } = useI18n();
  return <li className="ga-smart-result">
    <GaBlueprintBox label={t("bpGame")} className="ga-smart-bp-cover" />
    <div className="ga-smart-bp-panel">
      <GaBlueprintBox label={t("bpWhy")}><GaBlueprintLines sizes={["l", "m"]} /></GaBlueprintBox>
      <GaBlueprintBox label={t("bpMatches")}><GaBlueprintPills count={3} /></GaBlueprintBox>
      <GaBlueprintBox label={t("bpModes")}><GaBlueprintPills count={2} /></GaBlueprintBox>
      <GaBlueprintBox label={t("bpCritics")}><GaBlueprintLines sizes={["l", "s"]} /></GaBlueprintBox>
      <GaBlueprintBox label={t("bpRate")}><GaBlueprintPills count={2} /></GaBlueprintBox>
    </div>
  </li>;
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
  return <section className="ga-smart" aria-labelledby="ga-smart-search-title">
    <header className="ga-stack">
      <h3 id="ga-smart-search-title" className="ga-home-card-title"><Wand2 size={20} aria-hidden="true" />{t("smartSearchTitle")}{picks.length ? <span className="ga-hint">{t("smartSearchCount", { count: picks.length })}</span> : null}</h3>
      <p>{answer?.reply || t("smartSearchIntro")}</p>
    </header>
    {picks.length ? <ul ref={grid} className="ga-smart-grid">{picks.map(pick => <ResultCard key={gameKey(pick.game)} pick={pick} onOpenGame={onOpenGame} preference={preferences[pick.game.id]} onRate={rate} />)}</ul> : <>
      <p className="ga-hint">{t("smartSearchEmpty")}</p>
      <GaBlueprint caption={t("bpCaption")}><ul className="ga-smart-grid"><ResultBlueprint /><ResultBlueprint /></ul></GaBlueprint>
    </>}
  </section>;
}
