import { Trash2, ExternalLink } from "lucide-react";
import { Trash, ClockCounterClockwise } from "@phosphor-icons/react";
import GaFloat from "./components/ga/FloatPanel";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { loadDetails } from "./api";
import { setAppScreen } from "./appScreen";
import { GaButton } from "./components/ga/Buttons";
import { GaPadButton } from "./components/ga/PadButton";
import { GameAnswer } from "./components/ga/GameFacts";
import TasteAffinity, { affinityOf } from "./TasteAffinity";
import { openWebPage } from "./externalLinks";
import { useI18n } from "./i18n";
import { clearMcpSuggestions, gameKey, markMcpSuggestionSeen, removeMcpSuggestion, useMcpSuggestions, type McpArticle, type McpSuggestion, type McpYourGame } from "./mcpSuggestions";
import { gameMatchesLibraryFeature, type LibraryFeatureKey } from "./libraryCapabilities";
import { confirmNotice } from "./notice/notice";
import SteamCover from "./SteamCover";
import { isHlsSource, selectSteamTrailer, steamTrailerSource } from "./steamTrailer";
import { rememberTasteGame } from "./tasteProfile";
import type { CatalogGame, SteamMetadata } from "./types";
import "./ai-reports.css";
import { AiConnectText } from "./components/ga/AiConnectText";
import { SAMPLE_GAMES } from "./sampleGames";
import { GaFolio } from "./components/ga/Folio";
import { selectNavigationSection } from "./navigation/navigationSelection";
import ReportSlides, { type YourGameRow } from "./ReportSlides";
import { queryCatalogCache } from "./catalogCache";
import { useLibraryScan } from "./libraryScan";
import { readRatings } from "./mcp/magazineTools";
import { hoursPlayed } from "./steamPlaytime";
import { useSteamIcons } from "./steamIcons";
import { rankedGenres } from "./libraryGenres";
/** Los modos de juego que la portada de un informe muestra (ReportSlides.tsx elige uno de cada familia). */
const PLAY_MODES: LibraryFeatureKey[] = ["single_player", "online_coop", "local_coop", "shared_split_screen", "coop", "coop_lan", "online_multiplayer", "local_multiplayer", "multiplayer_lan", "multiplayer", "mmo"];
import rooftopsShot from "./assets/smart-covers/neon-rooftops.jpg";
import fightShot from "./assets/smart-covers/neon-fight.jpg";
import workshopShot from "./assets/smart-covers/neon-workshop.jpg";
import portraitShot from "./assets/smart-covers/neon-portrait.jpg";
import skylineShot from "./assets/smart-covers/neon-skyline.jpg";
import chaseShot from "./assets/smart-covers/neon-chase.jpg";

const SEEN_AFTER_MS = 4000;

const heroOf = (game: CatalogGame) => game.app_id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/library_hero.jpg` : game.hero_image ?? game.header_image ?? undefined;
const openLink = (url: string) => void openWebPage(url);

/** What the game's own Steam page adds to the report: its trailer and its screenshots (loaded once the report is open). */
function useSteamMedia(game: CatalogGame) {
  const [media, setMedia] = useState<{ video?: string; poster?: string; shots: string[]; steam?: SteamMetadata | null }>({ shots: [] });
  useEffect(() => {
    let alive = true;
    setMedia({ shots: [] });
    void loadDetails(game.id, game).then(details => {
      if (!alive) return;
      const movie = selectSteamTrailer(details.steam?.movies);
      const source = steamTrailerSource(movie);
      setMedia({
        steam: details.steam,
        video: source && !isHlsSource(source) ? source : undefined,
        poster: movie?.thumbnail ?? undefined,
        shots: (details.steam?.screenshots ?? []).map(shot => shot.full ?? shot.thumbnail).filter((url): url is string => Boolean(url)),
      });
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [game]);
  return media;
}

/**
 * «Tus juegos» of a report: the AI only says which games (by AppID) and what each shares with the suggestion; the name,
 * the player's hours, their like and Steam's icon (the one of the taste profile) come from Game Access. Reports saved
 * before keep the name, hours and like their AI wrote.
 */
function useYourGames(rows: McpYourGame[] = []): YourGameRow[] {
  const ids = rows.flatMap(row => row.appId ? [row.appId] : []);
  const key = ids.join(",");
  const [games, setGames] = useState<Map<number, CatalogGame>>(new Map());
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    const appIds = key.split(",").map(Number);
    void queryCatalogCache({ app_ids: appIds, limit: appIds.length })
      .then(found => { if (alive) setGames(new Map(found.items.flatMap(game => game.app_id ? [[game.app_id, game] as const] : []))); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [key]);
  const icons = useSteamIcons(ids);
  const library = useLibraryScan().games;
  const ratings = readRatings();
  return rows.flatMap((row, n) => {
    const game = row.appId ? games.get(row.appId) : undefined;
    const name = game?.name ?? library.find(own => own.app_id && own.app_id === row.appId)?.name ?? row.game;
    if (!name) return [];
    const hours = row.appId ? Math.round(hoursPlayed(game?.id ?? 0, row.appId) * 10) / 10 : 0;
    return [{
      key: String(row.appId ?? `${n}:${name}`), name, shares: row.shares,
      hours: hours || row.hours, liked: (game ? ratings[game.id] === 1 : false) || row.liked,
      icon: row.appId ? icons[row.appId] ?? game?.capsule_image ?? undefined : undefined,
    }];
  });
}

/** One report: the fixed slide presentation (ReportSlides.tsx) filled with what the AI wrote about the game. */
function Report({ pick, preference, onRate, onOpenGame, onList, history }: { history?: ReactNode; onList?: () => void; pick: McpSuggestion; preference?: 1 | -1; onRate: (game: CatalogGame, value: 1 | -1) => void; onOpenGame: (game: CatalogGame) => void }) {
  const { t, locale } = useI18n();
  const { game } = pick;
  const report = pick.report ?? {};
  const media = useSteamMedia(game);
  const root = useRef<HTMLElement>(null);
  const key = gameKey(game);
  const hero = heroOf(game);
  const date = pick.at ? new Date(pick.at).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) : "";
  const shots = [...new Set([...(report.screenshots ?? []), ...media.shots])].slice(0, 8);
  const hasAffinity = Boolean(affinityOf({ ...game, steam: media.steam }));
  const links = [...(report.links ?? []), ...(game.steam_url ? [{ label: t("aiReportSteam"), url: game.steam_url }] : game.app_id ? [{ label: t("aiReportSteam"), url: `https://store.steampowered.com/app/${game.app_id}` }] : [])];


  const pictures = shots.length ? shots : hero ? [hero] : [];
  const yourGames = useYourGames(report.article?.yourGames);
  if (report.folio?.pages.length) return <GaFolio folio={report.folio} name={game.name}
    cover={game.capsule_image || (game.app_id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/library_600x900.jpg` : undefined)}
    shots={[...shots, hero, game.header_image].filter((src): src is string => !!src)}
    onBack={() => selectNavigationSection("explore", "smartSearch")} onList={onList}
    actions={<><GameAnswer like={preference} onRate={value => onRate(game, value)} onOpen={() => { setAppScreen("games"); onOpenGame(game); }} />
      <GaButton aria-label={t("aiSuggestRemove")} onClick={() => removeMcpSuggestion(key)}><Trash2 /></GaButton></>} />;
  return <article ref={root} className="ga-report" aria-label={game.name}>
    <ReportSlides data={{
      name: game.name, appId: game.app_id, yourGames, fresh: !pick.seen, meta: [date ? t("aiReportCreated", { date }) : null, pick.seen ? null : t("aiReportNew")].filter(Boolean).join(" · "),
      why: pick.why, article: report.article ?? { hook: pick.why }, good: report.good || pick.pros, bad: report.bad || pick.cons,
      pictures, genres: rankedGenres(game), score: game.steam_review_score, scoreCount: game.steam_review_count,
      modes: PLAY_MODES.filter(mode => gameMatchesLibraryFeature(game, mode)), requiredAge: Number.parseInt(String(game.required_age ?? ""), 10) || null,
      radar: hasAffinity ? <TasteAffinity plain game={game} steam={media.steam} /> : null,
      answer: <GameAnswer padOpen like={preference} onRate={value => onRate(game, value)} onOpen={() => { setAppScreen("games"); onOpenGame(game); }} />,
      links: links.length ? <>{links.map(link => <GaButton key={link.url} icon={<ExternalLink size={16} aria-hidden="true" />} onClick={() => openLink(link.url)}>{link.label}</GaButton>)}</> : undefined,
      tools: <>{history}<GaPadButton ink="shadow" color="var(--ga-slides-bad)" label={t("aiSuggestRemove")} icon={<Trash weight="fill" color="var(--ga-slides-bad)" />} onClick={() => removeMcpSuggestion(key)} /></>,
    }} />
  </article>;
}

/** The made-up report of the empty screen: the same presentation, with sample content and pictures. */
function SampleReport({ history }: { history: ReactNode }) {
  const { t } = useI18n();
  const sampleArticle: McpArticle = {
    headline: t("aiSampleHeadline"), tagline: t("aiSampleTagline"), hook: t("aiSampleHook"), fit: t("aiSampleFit"),
    gameplay: t("aiSampleGameplay"),
    comparisons: [{ game: SAMPLE_GAMES[4].name, text: t("aiSampleVersus1") }, { game: SAMPLE_GAMES[1].name, text: t("aiSampleVersus2") }],
    reception: t("aiSampleReception"), scores: [{ source: t("aiSampleOutlet1"), score: "84" }, { source: t("aiSampleOutlet2"), score: "8/10" }],
    voices: [
      { text: t("aiSampleQuote1"), by: t("aiSampleBy1"), tone: "good" }, { text: t("aiSampleQuote3"), by: t("aiSampleBy3"), tone: "bad" },
      { text: t("aiSampleQuote2"), by: t("aiSampleBy2"), tone: "good" }, { text: t("aiSampleQuote4"), by: t("aiSampleBy4"), tone: "bad" },
    ],
    verdict: t("aiSampleFinal"),
    age: "PEGI 16",
  };
  return <article className="ga-report">
    <ReportSlides data={{
      name: SAMPLE_GAMES[0].name, meta: t("smartSampleTag"), yourGames: [
        { key: "4", name: SAMPLE_GAMES[4].name, icon: SAMPLE_GAMES[4].cover, hours: 212, shares: t("aiSampleShares1") },
        { key: "1", name: SAMPLE_GAMES[1].name, icon: SAMPLE_GAMES[1].cover, hours: 96, shares: t("aiSampleShares2") },
        { key: "3", name: SAMPLE_GAMES[3].name, icon: SAMPLE_GAMES[3].cover, hours: 41, shares: t("aiSampleShares3") },
        { key: "2", name: SAMPLE_GAMES[2].name, icon: SAMPLE_GAMES[2].cover, liked: true, shares: t("aiSampleShares4") },
      ], why: t("aiSampleVerdict"), article: sampleArticle,
      pictures: [skylineShot, rooftopsShot, fightShot, portraitShot, workshopShot, chaseShot],
      genres: ["action", "adventure", "open_world", "sci_fi"], modes: ["single_player", "online_coop"], score: 88, scoreCount: 12400, radar: <TasteAffinity plain sample />, answer: <GameAnswer padOpen />,
      logo: <span>{SAMPLE_GAMES[0].name}</span>, tools: history,
    }} />
  </article>;
}

/** One earlier report in the history: the game's cover, its name, the date and "new". */
function HistoryItem({ art, name, when, fresh, current, onPick }: { art: ReactNode; name: string; when: string; fresh?: boolean; current?: boolean; onPick?: () => void }) {
  const { t } = useI18n();
  return <li><button type="button" className="ga-report-mini" aria-current={current || undefined} disabled={!onPick} onClick={onPick}>
    <span className="ga-report-mini-art">{art}</span>
    <span><b>{name}</b><small>{when}</small>{fresh ? <i>{t("aiReportNew")}</i> : null}</span>
  </button></li>;
}

/**
 * The history of reports: a small button beside the presentation's tools ("History · N"). It opens a floating panel
 * (GaFloat) with every report, newest first; choosing one closes it and starts that report's presentation.
 */
function ReportHistory({ count, children, foot }: { count: number; children: (close: () => void) => ReactNode; foot?: ReactNode }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <>
    <GaButton icon={<ClockCounterClockwise weight="fill" size={16} aria-hidden="true" />} aria-expanded={open} onClick={() => setOpen(!open)}>{t("aiReportsHistory", { count })}</GaButton>
    {open ? <GaFloat id="ai-report-history" title={t("aiReportsTitle")} lead={t("aiReportsLead")} className="ga-report-history" onClose={close} foot={foot}>
      <ul>{children(close)}</ul>
    </GaFloat> : null}
  </>;
}

/**
 * Explorar › Sugerencias IA (Seba, 2026-12-04; slides 2026-12-15): the player's own AI studies a game and writes a report
 * through the MCP door (suggest_games). The open report fills the whole section as a slide presentation (ReportSlides.tsx);
 * it always opens on the newest report, and a small History button opens the earlier ones in a floating panel.
 * Like / Dislike correct the AI's criterion. Reports are kept; each answer adds to them (mcpSuggestions.ts).
 */
export default function AiReports({ onOpenGame, preferences, onPreference }: { onOpenGame: (game: CatalogGame) => void; preferences: Record<number, 1 | -1>; onPreference: (gameId: number, value: 1 | -1) => void }) {
  const { t, locale } = useI18n();
  const answer = useMcpSuggestions("suggest");
  const picks = answer?.picks ?? [];
  const [chosen, setChosen] = useState<number | null>(null);
  const [library, setLibrary] = useState(false);
  const first = picks[0];
  useEffect(() => {
    if (first?.report?.folio && !first.seen) { setChosen(gameKey(first.game)); setLibrary(false); }
  }, [first?.at]);
  const current = picks.find(pick => gameKey(pick.game) === chosen) ?? picks[0];
  const currentKey = current ? gameKey(current.game) : null;
  // A report stops being new once the player has had it open for a few seconds.
  useEffect(() => {
    if (currentKey == null) return undefined;
    const timer = window.setTimeout(() => markMcpSuggestionSeen(currentKey), SEEN_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [currentKey, current?.at]);
  if (!current) return <section className="ga-reports-page" aria-label={t("aiSuggestTitle")}>
    <SampleReport history={<ReportHistory count={1}>{() => SAMPLE_GAMES.slice(0, 1).map((sample, item) =>
      <HistoryItem key={sample.name} art={<img src={sample.cover} alt="" />} name={sample.name} when={t("smartSampleTag")} fresh={item === 0} current={item === 0} />)}</ReportHistory>} />
    <aside className="ga-reports-notice"><p><AiConnectText textKey="aiSuggestEmpty" /></p></aside>
  </section>;
  const clear = async () => {
    const sure = await confirmNotice({ title: t("aiSuggestClearTitle", { count: picks.length }), text: t("aiSuggestClearText"), confirmLabel: t("aiSuggestClear"), cancelLabel: t("noticeCancel"), kind: "danger" });
    if (sure) clearMcpSuggestions("suggest");
  };
  const rate = (game: CatalogGame, value: 1 | -1) => { rememberTasteGame(game); onPreference(game.id, value); };
  if (current.report?.folio?.pages.length && !library) return <Report key={currentKey + "-" + current.at} pick={current}
    preference={preferences[current.game.id]} onRate={rate} onOpenGame={onOpenGame} onList={() => setLibrary(true)} />;
  const history = <ReportHistory count={picks.length}
    foot={<GaButton icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => void clear()}>{t("aiSuggestClear")}</GaButton>}>
    {close => picks.map(pick => {
      const id = gameKey(pick.game);
      return <HistoryItem key={id} art={<SteamCover game={pick.game} />} name={pick.game.name} fresh={!pick.seen} current={id === currentKey}
        when={pick.at ? new Date(pick.at).toLocaleDateString(locale, { day: "numeric", month: "short" }) : ""} onPick={() => { setChosen(id); setLibrary(false); close(); }} />;
    })}
  </ReportHistory>;
  return <section className="ga-reports-page" aria-label={t("aiSuggestTitle")}>
    <Report key={currentKey} pick={current} preference={preferences[current.game.id]} onRate={rate} onOpenGame={onOpenGame} history={history} />
  </section>;
}
