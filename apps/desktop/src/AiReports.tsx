import { ArrowRight, Trash2, ThumbsDown, ThumbsUp, Play, Sparkles, ExternalLink } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { loadDetails } from "./api";
import { setAppScreen } from "./appScreen";
import { GaGhost } from "./components/ga/Ghost";
import { GaButton } from "./components/ga/Buttons";
import { GaTags, type GaTagItem } from "./components/ga/Tags";
import { playModes } from "./gameModes";
import { openWebPage } from "./externalLinks";
import { useI18n } from "./i18n";
import { clearMcpSuggestions, gameKey, markMcpSuggestionSeen, removeMcpSuggestion, useMcpSuggestions, type McpSuggestion } from "./mcpSuggestions";
import { gsap, motionOk } from "./motion/gsap";
import { confirmNotice } from "./notice/notice";
import SteamCover from "./SteamCover";
import { isHlsSource, selectSteamTrailer, steamTrailerSource } from "./steamTrailer";
import { rememberTasteGame } from "./tasteProfile";
import type { CatalogGame } from "./types";
import "./ai-reports.css";

/** How far each row of panels floats (px) while the page scrolls: slight, and it settles back when the scrolling stops, so at rest the grid is exact. */
const ROW_FLOAT = [4, 6, 8, 10, 12];
const FLOAT_SETTLE_MS = 140;
const SEEN_AFTER_MS = 4000;

const paragraphs = (text?: string) => (text ?? "").split(/\n{2,}/).map(part => part.trim()).filter(Boolean);
const heroOf = (game: CatalogGame) => game.app_id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/library_hero.jpg` : game.hero_image ?? game.header_image ?? undefined;
const openLink = (url: string) => void openWebPage(url);

/** What the game's own Steam page adds to the report: its trailer and its screenshots (loaded once the report is open). */
function useSteamMedia(game: CatalogGame) {
  const [media, setMedia] = useState<{ video?: string; poster?: string; shots: string[] }>({ shots: [] });
  useEffect(() => {
    let alive = true;
    setMedia({ shots: [] });
    void loadDetails(game.id, game).then(details => {
      if (!alive) return;
      const movie = selectSteamTrailer(details.steam?.movies);
      const source = steamTrailerSource(movie);
      setMedia({
        video: source && !isHlsSource(source) ? source : undefined,
        poster: movie?.thumbnail ?? undefined,
        shots: (details.steam?.screenshots ?? []).map(shot => shot.full ?? shot.thumbnail).filter((url): url is string => Boolean(url)),
      });
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [game]);
  return media;
}

function Panel({ row, span, tone, title, kicker, children }: { row: number; span: number; tone?: "good" | "bad"; title: string; kicker?: string; children: React.ReactNode }) {
  return <section className="ga-report-panel" data-row={row} data-span={span} data-tone={tone}>
    <h4 className="ga-report-head">{title}{kicker ? <span>{kicker}</span> : null}</h4>
    {children}
  </section>;
}

/** One report: the game's art behind and, over it, the panels of a head-up display laid on a 12-column grid. */
function Report({ pick, preference, onRate, onOpenGame }: { pick: McpSuggestion; preference?: 1 | -1; onRate: (game: CatalogGame, value: 1 | -1) => void; onOpenGame: (game: CatalogGame) => void }) {
  const { t, locale } = useI18n();
  const { game } = pick;
  const report = pick.report ?? {};
  const media = useSteamMedia(game);
  const root = useRef<HTMLElement>(null);
  const key = gameKey(game);
  const hero = heroOf(game);
  const year = game.release_date?.match(/\d{4}/)?.[0];
  const maker = (game.developers ?? [])[0];
  const date = pick.at ? new Date(pick.at).toLocaleDateString(locale, { day: "numeric", month: "short" }) : "";
  const modes: GaTagItem[] = playModes(game).map(mode => ({ key: mode.key, label: mode.players ? `${t(`playMode_${mode.key}`)} · ${t("playModeUpTo", { count: mode.players })}` : t(`playMode_${mode.key}`) }));
  const played: GaTagItem[] = (report.played ?? pick.similar ?? []).map(name => ({ key: name, label: name }));
  const shots = [...new Set([...(report.screenshots ?? []), ...media.shots])].slice(0, 6);
  const why = paragraphs(report.analysis);
  const good = paragraphs(report.good), bad = paragraphs(report.bad);
  const hasAffinity = report.affinity != null || Boolean(report.axes?.length);
  const hasWatch = shots.length > 0 || Boolean(report.videos?.length);
  const links = [...(report.links ?? []), ...(game.steam_url ? [{ label: t("aiReportSteam"), url: game.steam_url }] : game.app_id ? [{ label: t("aiReportSteam"), url: `https://store.steampowered.com/app/${game.app_id}` }] : [])];
  const score = game.steam_review_score;

  // The panels rise one after another each time a report opens.
  useLayoutEffect(() => {
    const host = root.current;
    if (!host || !motionOk()) return;
    const parts = host.querySelectorAll(".ga-report-panel, .ga-report-cover, .ga-report-trailer, .ga-report-title-row");
    const tween = gsap.fromTo(parts, { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: "power3.out", stagger: 0.07, clearProps: "transform,opacity" });
    return () => { tween.kill(); gsap.set(parts, { clearProps: "transform,opacity" }); };
  }, [key]);

  // Float: only while the page scrolls (by how fast it goes) and back to rest when it stops.
  useEffect(() => {
    const host = root.current;
    if (!host || !motionOk()) return;
    let last = 0, timer = 0;
    const apply = (step: number) => host.querySelectorAll<HTMLElement>("[data-row]").forEach(part => part.style.setProperty("--ga-report-dy", `${-step * (ROW_FLOAT[Number(part.dataset.row)] ?? 0)}px`)); // i18n-ignore: code, not text
    const onScroll = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (!target || !("scrollTop" in target) || !target.contains(host)) return;
      const step = Math.max(-1, Math.min(1, (target.scrollTop - last) / 100));
      last = target.scrollTop;
      apply(step);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => apply(0), FLOAT_SETTLE_MS);
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => { document.removeEventListener("scroll", onScroll, true); window.clearTimeout(timer); };
  }, [key]);

  return <article ref={root} className="ga-report" aria-label={game.name}>
    {hero ? <img className="ga-report-art" src={hero} alt="" draggable={false} onError={event => { event.currentTarget.hidden = true; }} /> : null}
    <div className="ga-report-page">
      <header className="ga-report-title-row" data-row="0">
        <p className="ga-report-eyebrow">{pick.seen ? null : <b>{t("aiReportNew")}</b>}<span>{t("aiReportDated", { date })}</span></p>
        <h3 className="ga-report-title">{game.name}</h3>
        <p className="ga-report-sub">{pick.why}{maker || year ? <small>{[maker, year].filter(Boolean).join(" · ")}</small> : null}</p>
      </header>
      <div className="ga-report-cover" data-row="0"><SteamCover game={game} /></div>
      <div className="ga-report-trailer" data-row="0">
        {media.video ? <video src={media.video} poster={media.poster} controls preload="metadata" playsInline tabIndex={-1} aria-label={t("aiReportTrailer")} /> : hero ? <img src={hero} alt="" draggable={false} /> : null}
      </div>

      {hasAffinity ? <Panel row={1} span={6} title={t("aiReportAffinity")} kicker={t("aiReportAffinityOf")}>
        <div className="ga-report-affinity">
          {report.affinity != null ? <div className="ga-report-ring" style={{ ["--ga-p" as string]: report.affinity }}><div><b>{report.affinity}%</b></div></div> : null}
          {report.axes?.length ? <div className="ga-report-axes">{report.axes.map(axis => <div key={axis.label} className="ga-report-axis"><span>{axis.label}</span><div className="ga-report-bar"><i style={{ width: `${axis.value}%` }} /></div><b>{axis.value}</b></div>)}</div> : null}
        </div>
      </Panel> : null}
      <Panel row={1} span={hasAffinity ? 6 : 12} title={t("aiReportWhy")}>
        {(why.length ? why : [pick.why]).filter(Boolean).map((text, index) => <p key={index}>{text}</p>)}
        <GaTags items={played} label={t("aiReportPlayed")} />
      </Panel>

      {good.length || pick.pros?.length ? <Panel row={2} span={bad.length || pick.cons?.length ? 6 : 12} tone="good" title={t("aiStudyGood")}>
        {good.length ? good.map((text, index) => <p key={index}>{text}</p>) : <ul>{pick.pros?.map(item => <li key={item}>{item}</li>)}</ul>}
        {pick.critics ? <p className="ga-report-numbers">{pick.critics}</p> : score ? <p className="ga-report-numbers">{t("aiStudyScore", { score })}</p> : null}
      </Panel> : null}
      {bad.length || pick.cons?.length ? <Panel row={2} span={good.length || pick.pros?.length ? 6 : 12} tone="bad" title={t("aiStudyBad")}>
        {bad.length ? bad.map((text, index) => <p key={index}>{text}</p>) : <ul>{pick.cons?.map(item => <li key={item}>{item}</li>)}</ul>}
      </Panel> : null}

      <Panel row={3} span={hasWatch ? 6 : 12} title={t("aiReportHow")}>
        <GaTags items={modes} label={t("aiStudyModes")} />
        {report.coop ? paragraphs(report.coop).map((text, index) => <p key={index}>{text}</p>) : null}
      </Panel>
      {hasWatch ? <Panel row={3} span={6} title={t("aiReportWatch")}>
        {shots.length ? <div className="ga-report-shots">{shots.slice(0, 3).map((url, index) => <img key={url} src={url} alt={t("aiReportShotAria", { n: index + 1, name: game.name })} loading="lazy" draggable={false} />)}</div> : null}
        {report.videos?.map(video => <button key={video.url} type="button" className="ga-report-video" onClick={() => openLink(video.url)} aria-label={t("aiReportVideoOpen", { title: video.title })}><span><Play size={18} aria-hidden="true" /></span><b>{video.title}</b></button>)}
      </Panel> : null}

      {links.length ? <Panel row={4} span={12} title={t("aiReportMore")}>
        <div className="ga-actions">{links.map(link => <GaButton key={link.url} icon={<ExternalLink size={16} aria-hidden="true" />} onClick={() => openLink(link.url)}>{link.label}</GaButton>)}</div>
      </Panel> : null}
    </div>
    <div className="ga-report-actions">
      <GaButton variant={preference === 1 ? "primary" : "secondary"} aria-pressed={preference === 1} icon={<ThumbsUp size={16} aria-hidden="true" />} onClick={() => onRate(game, 1)}>{t("uiMeGusta")}</GaButton>
      <GaButton variant={preference === -1 ? "danger" : "secondary"} aria-pressed={preference === -1} icon={<ThumbsDown size={16} aria-hidden="true" />} onClick={() => onRate(game, -1)}>{t("uiNoMeGusta")}</GaButton>
      <GaButton variant="primary" icon={<ArrowRight size={16} aria-hidden="true" />} onClick={() => { setAppScreen("games"); onOpenGame(game); }}>{t("aiStudyOpen")}</GaButton>
      <GaButton icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => removeMcpSuggestion(key)}>{t("aiSuggestRemove")}</GaButton>
    </div>
  </article>;
}

/**
 * What the screen will look like once the AI writes a report, drawn with the real pieces and made-up content, out of focus
 * (components/ga/Ghost.tsx): the list of reports on the left and, on the right, the open one with its panels. No game in it.
 */
const GHOST_AFFINITY = 86;
function ReportGhost() {
  const { t } = useI18n();
  const name = t("smartGhostName"), text = t("smartGhostWhy"), critics = t("smartGhostCritics");
  const tags = (labels: string[]): GaTagItem[] => labels.map(label => ({ key: label, label }));
  return <section className="ga-reports">
    <nav className="ga-report-rail">
      <h3 className="ga-report-rail-title">{t("aiReportsTitle")}</h3>
      <ul>{[0, 1, 2].map(item => <li key={item}>
        <button type="button" className="ga-report-mini" aria-current={item === 0 || undefined} tabIndex={-1}>
          <span className="ga-report-mini-art"><span className="ga-ghost-art" /></span>
          <span><b>{name}</b><small>{`${t("smartGhostYear")} · ${GHOST_AFFINITY - item * 7}%`}</small>{item === 0 ? <i>{t("aiReportNew")}</i> : null}</span>
        </button>
      </li>)}</ul>
    </nav>
    <article className="ga-report">
      <div className="ga-report-page">
        <header className="ga-report-title-row" data-row="0">
          <h3 className="ga-report-title">{name}</h3>
          <p className="ga-report-sub">{text}</p>
        </header>
        <div className="ga-report-cover" data-row="0"><span className="ga-ghost-art" /></div>
        <div className="ga-report-trailer" data-row="0"><span className="ga-ghost-art" /></div>
        <Panel row={1} span={6} title={t("aiReportAffinity")} kicker={t("aiReportAffinityOf")}>
          <div className="ga-report-affinity">
            <div className="ga-report-ring" style={{ ["--ga-p" as string]: GHOST_AFFINITY }}><div><b>{`${GHOST_AFFINITY}%`}</b></div></div>
            <div className="ga-report-axes">{[t("smartGhostTag1"), t("smartGhostTag2"), t("smartGhostTag3")].map((label, index) => <div key={label} className="ga-report-axis"><span>{label}</span><div className="ga-report-bar"><i style={{ width: `${GHOST_AFFINITY - index * 12}%` }} /></div><b>{GHOST_AFFINITY - index * 12}</b></div>)}</div>
          </div>
        </Panel>
        <Panel row={1} span={6} title={t("aiReportWhy")}><p>{text}</p></Panel>
        <Panel row={2} span={6} tone="good" title={t("aiStudyGood")}><p>{text}</p><p className="ga-report-numbers">{critics}</p></Panel>
        <Panel row={2} span={6} tone="bad" title={t("aiStudyBad")}><p>{text}</p></Panel>
        <Panel row={3} span={12} title={t("aiReportHow")}><GaTags items={tags([t("smartGhostMode1"), t("smartGhostMode2")])} label={t("aiStudyModes")} /></Panel>
      </div>
    </article>
  </section>;
}

/**
 * Explorar › Sugerencias IA (Seba, 2026-12-04): the player's own AI studies a game and writes a report through the MCP
 * door. On the left, the list of reports (dated, with the affinity and "new" until opened); on the right the open one:
 * the game's art, big, with panels over it (affinity, why, good, bad, how it plays, pictures, videos, links) on a grid,
 * and Like / Dislike to correct the AI's criterion. Reports are kept; each answer adds to them (mcpSuggestions.ts).
 */
export default function AiReports({ onOpenGame, preferences, onPreference }: { onOpenGame: (game: CatalogGame) => void; preferences: Record<number, 1 | -1>; onPreference: (gameId: number, value: 1 | -1) => void }) {
  const { t, locale } = useI18n();
  const answer = useMcpSuggestions("suggest");
  const picks = answer?.picks ?? [];
  const [chosen, setChosen] = useState<number | null>(null);
  const current = picks.find(pick => gameKey(pick.game) === chosen) ?? picks[0];
  const currentKey = current ? gameKey(current.game) : null;
  // A report stops being new once the player has had it open for a few seconds.
  useEffect(() => {
    if (currentKey == null) return undefined;
    const timer = window.setTimeout(() => markMcpSuggestionSeen(currentKey), SEEN_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [currentKey]);
  if (!current) return <section className="ga-reports-empty" aria-labelledby="ga-reports-title">
    <h3 id="ga-reports-title" className="ga-home-card-title"><Sparkles size={20} aria-hidden="true" />{t("aiSuggestTitle")}</h3>
    <p className="ga-hint">{t("aiSuggestEmpty")}</p>
    <GaGhost caption={t("bpCaption")} className="ga-report-ghost"><ReportGhost /></GaGhost>
  </section>;
  const clear = async () => {
    const sure = await confirmNotice({ title: t("aiSuggestClearTitle", { count: picks.length }), text: t("aiSuggestClearText"), confirmLabel: t("aiSuggestClear"), cancelLabel: t("noticeCancel"), kind: "danger" });
    if (sure) clearMcpSuggestions("suggest");
  };
  const rate = (game: CatalogGame, value: 1 | -1) => { rememberTasteGame(game); onPreference(game.id, value); };
  return <section className="ga-reports" aria-labelledby="ga-reports-title">
    <nav className="ga-report-rail" aria-label={t("aiReportsList")}>
      <h3 id="ga-reports-title" className="ga-report-rail-title">{t("aiReportsTitle")}</h3>
      <p className="ga-hint">{t("aiReportsLead")}</p>
      <ul>
        {picks.map(pick => {
          const id = gameKey(pick.game);
          const when = pick.at ? new Date(pick.at).toLocaleDateString(locale, { day: "numeric", month: "short" }) : "";
          const fit = pick.report?.affinity;
          return <li key={id}>
            <button type="button" className="ga-report-mini" aria-current={id === currentKey || undefined} onClick={() => setChosen(id)}>
              <span className="ga-report-mini-art"><SteamCover game={pick.game} /></span>
              <span><b>{pick.game.name}</b><small>{[when, fit != null ? `${fit}%` : ""].filter(Boolean).join(" · ")}</small>{pick.seen ? null : <i>{t("aiReportNew")}</i>}</span>
            </button>
          </li>;
        })}
      </ul>
      <GaButton icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => void clear()}>{t("aiSuggestClear")}</GaButton>
    </nav>
    <Report key={currentKey} pick={current} preference={preferences[current.game.id]} onRate={rate} onOpenGame={onOpenGame} />
  </section>;
}
