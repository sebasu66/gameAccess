import { Sparkles, ThumbsDown, ThumbsUp, User, Users } from "lucide-react";
import { FileText } from "@phosphor-icons/react";
import { SheetScore } from "../../DetailSheet";
import { playModes } from "../../gameModes";
import { useI18n } from "../../i18n";
import type { McpMatch } from "../../mcpSuggestions";
import type { CatalogGame } from "../../types";
import { GaButton } from "./Buttons";
import { GaPadButton } from "./PadButton";
import { GaTags, type GaTagItem } from "./Tags";
import "./game-facts.css";

/**
 * What Game Access knows about a game the AI found, and the player's answer to it. One piece for every place that shows
 * it (Búsqueda smart's cards and Sugerencias IA's reports), so a report never says less than a search result.
 */
export interface GameMode { key: string; label: string; single?: boolean }
export interface Facts { score?: number | null; scoreCount?: number | null; why?: string; matches: GaTagItem[]; modes: GameMode[]; critics?: string; similar?: string[] }

const FIT_TONE = { yes: "ok", partly: "part", no: "no" } as const;
/** Los botones de sí y no son los de la ficha de detalle (LibraryDetailPanel). */
const PAD_INK = { ink: "outlined", halo: true } as const;

/** The facts of a catalog game, as the screens show them. */
export function useGameFacts() {
  const { t } = useI18n();
  return (game: CatalogGame, said: { matches?: McpMatch[]; critics?: string; similar?: string[] }): Facts => ({
    score: game.steam_review_score,
    scoreCount: game.steam_review_count,
    matches: (said.matches ?? []).map(match => ({ key: match.label, label: match.label, tone: FIT_TONE[match.fit] })),
    modes: playModes(game).map(mode => ({ key: mode.key, label: mode.players ? `${t(`playMode_${mode.key}`)} · ${t("playModeUpTo", { count: mode.players })}` : t(`playMode_${mode.key}`), single: mode.key === "single" })),
    critics: said.critics,
    similar: said.similar,
  });
}

/** Made-up facts for the empty screens. */
export function useSampleFacts(): Facts {
  const { t } = useI18n();
  const tags = [t("smartGhostTag1"), t("smartGhostTag2"), t("smartGhostTag3")];
  return {
    score: 88,
    matches: tags.map((label, index) => ({ key: label, label, tone: index < 2 ? "ok" : "part" })),
    modes: [{ key: "ghost-1", label: t("smartGhostMode1"), single: true }, { key: "ghost-2", label: t("smartGhostMode2") }],
    critics: t("smartGhostCritics"),
  };
}

export function GameFacts({ score, scoreCount, why, matches, modes, critics, similar }: Facts) {
  const { t, localeTag } = useI18n();
  return <>
    {score != null ? <SheetScore value={Math.round(score)} percent source="steam" label={scoreCount ? t("detailSheetSteamScoreCount", { count: new Intl.NumberFormat(localeTag).format(scoreCount) }) : t("detailSheetSteamScore")} /> : null}
    {why ? <p className="ga-facts-why">{why}</p> : null}
    <GaTags items={matches} label={t("smartSearchMatches")} />
    <div className="ga-detail-modes" aria-label={t("aiStudyModes")}>{modes.map(mode => <span key={mode.key}>{mode.single ? <User aria-hidden="true" /> : <Users aria-hidden="true" />}{mode.label}</span>)}</div>
    {critics ? <p className="ga-facts-critics">{critics}</p> : null}
    {similar?.length ? <p className="ga-facts-similar"><Sparkles size={14} aria-hidden="true" />{t("aiStudySimilar", { names: similar.join(", ") })}</p> : null}
  </>;
}

/** Like, dislike and "see the sheet"; without `onOpen` (a sample) the sheet button is off. */
export function GameAnswer({ like, onRate, onOpen, padOpen = false }: { like?: 1 | -1; onRate?: (value: 1 | -1) => void; onOpen?: () => void; padOpen?: boolean }) {
  const { t } = useI18n();
  return <>
    <GaPadButton {...PAD_INK} className="ga-answer-like" toggle lit={like === 1} label={t("uiMeGusta")} icon={<ThumbsUp fill="currentColor" />} onClick={() => onRate?.(1)} />
    <GaPadButton {...PAD_INK} className="ga-answer-dislike" toggle lit={like === -1} label={t("uiNoMeGusta")} icon={<ThumbsDown fill="currentColor" />} onClick={() => onRate?.(-1)} />
    {padOpen ? <GaPadButton ink="shadow" icon={<FileText weight="fill" />} label={t("tasteSeeSheet")} disabled={!onOpen} onClick={onOpen}>{t("tasteSeeSheet")}</GaPadButton>
      : <GaButton variant="secondary" disabled={!onOpen} onClick={onOpen}>{t("tasteSeeSheet")}</GaButton>}
  </>;
}
