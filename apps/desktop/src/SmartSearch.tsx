import { Sparkles, ThumbsDown, ThumbsUp, Wand2 } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { GaGhost } from "./components/ga/Ghost";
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

interface PanelData { score?: string | number | null; why?: string; matches: GaTagItem[]; modes: GaTagItem[]; critics?: string; similar?: string[]; rate: { name: string; like?: 1 | -1; onRate?: (value: 1 | -1) => void } }

/** One result takes the room of two cards: the game's card on the left and, beside it, the panel of glass of the card's side menu. */
function ResultLayout({ art, name, year, panel, onOpen }: { art: ReactNode; name: string; year?: string; panel: PanelData; onOpen?: () => void }) {
  const { t } = useI18n();
  const { score, why, matches, modes, critics, similar, rate } = panel;
  return <li className="ga-smart-result">
    <div className="library-room-card-shell">
      <button type="button" className="library-room-card ga-smart-card" aria-label={t("selectGameAria", { name })} onClick={onOpen}>
        <span className="library-room-card-art"><span className="library-room-card-cover-base">{art}</span></span>
      </button>
      <div className="ga-card-caption"><span>{name}</span>{year ? <small>{year}</small> : null}</div>
    </div>
    <div className="ga-smart-panel">
      {score ? <span className="ga-smart-score">{t("aiStudyScore", { score })}</span> : null}
      {why ? <p className="ga-smart-why">{why}</p> : null}
      <GaTags items={matches} label={t("smartSearchMatches")} />
      <GaTags items={modes} label={t("aiStudyModes")} />
      {critics ? <p className="ga-smart-critics">{critics}</p> : null}
      {similar?.length ? <p className="ga-smart-similar"><Sparkles size={14} aria-hidden="true" />{t("aiStudySimilar", { names: similar.join(", ") })}</p> : null}
      <div className="ga-smart-rate">
        <GaButton variant={rate.like === 1 ? "primary" : "secondary"} aria-pressed={rate.like === 1} icon={<ThumbsUp size={16} aria-hidden="true" />} title={t("discoverLike", { name: rate.name })} onClick={() => rate.onRate?.(1)}>{t("uiMeGusta")}</GaButton>
        <GaButton variant={rate.like === -1 ? "danger" : "secondary"} aria-pressed={rate.like === -1} icon={<ThumbsDown size={16} aria-hidden="true" />} title={t("discoverDislike", { name: rate.name })} onClick={() => rate.onRate?.(-1)}>{t("uiNoMeGusta")}</GaButton>
      </div>
    </div>
  </li>;
}

/**
 * The game's card (the cover, as in the store's grid: faded until the pointer is on it, then it lifts and the light crosses it) and,
 * beside it, what the AI found: how it meets each request, how it plays and one line of critics. The card opens the detail.
 */
function ResultCard({ pick, onOpenGame, preference, onRate }: { pick: McpSuggestion; onOpenGame: (game: CatalogGame) => void; preference?: 1 | -1; onRate: (game: CatalogGame, value: 1 | -1) => void }) {
  const { t } = useI18n();
  const { game } = pick;
  const matches: GaTagItem[] = (pick.matches ?? []).map(match => ({ key: match.label, label: match.label, tone: FIT_TONE[match.fit] }));
  const modes: GaTagItem[] = playModes(game).map(mode => ({ key: mode.key, label: mode.players ? `${t(`playMode_${mode.key}`)} · ${t("playModeUpTo", { count: mode.players })}` : t(`playMode_${mode.key}`) }));
  // The AI's line of critics already carries the numbers: the score alone is only shown when there is no such line.
  return <ResultLayout art={<SteamCover game={game} />} name={game.name} year={game.release_date?.match(/\d{4}/)?.[0]} onOpen={() => onOpenGame(game)}
    panel={{ score: pick.critics ? null : game.steam_review_score, why: pick.why, matches, modes, critics: pick.critics, similar: pick.similar, rate: { name: game.name, like: preference, onRate: value => onRate(game, value) } }} />;
}

/** What a result will look like, shown as the real one with made-up content, out of focus (components/ga/Ghost.tsx): the same card and panel, no game in it. */
function ResultGhost() {
  const { t } = useI18n();
  const tags = (labels: string[], tones: Array<GaTagItem["tone"]>): GaTagItem[] => labels.map((label, index) => ({ key: label, label, tone: tones[index] }));
  return <ResultLayout art={<span className="ga-ghost-art" />} name={t("smartGhostName")} year={t("smartGhostYear")}
    panel={{ score: t("smartGhostScore"), why: t("smartGhostWhy"), matches: tags([t("smartGhostTag1"), t("smartGhostTag2"), t("smartGhostTag3")], ["ok", "ok", "part"]), modes: tags([t("smartGhostMode1"), t("smartGhostMode2")], [undefined, undefined]), critics: t("smartGhostCritics"), rate: { name: t("smartGhostName") } }} />;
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
      <GaGhost caption={t("bpCaption")}><ul className="ga-smart-grid"><ResultGhost /><ResultGhost /></ul></GaGhost>
    </>}
  </section>;
}
