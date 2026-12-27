import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { queryCatalogCache } from "./catalogCache";
import { markNewsRead, useNews } from "./centralDialog/useAnnouncements";
import GaCalendarLeaf from "./components/ga/CalendarLeaf";
import { GaButton } from "./components/ga/Buttons";
import { useI18n } from "./i18n";
import { gsap, motionOk } from "./motion/gsap";
import { downloadNewsLine, storedDownloadNews, type DownloadNews } from "./newDownloads";
import { gameIsAdult } from "./libraryQuality";
import { splitNewsGames } from "./NewsPanel";
import { parentalSearchFilters } from "./parentalControl";
import { SAMPLE_GAMES } from "./sampleGames";
import SteamCover from "./SteamCover";
import type { CatalogGame } from "./types";
import "./new-games.css";

const DAY = 86_400_000;

/** A game on a day's row: its cover and name; it opens the game. */
interface Tile { key: string; name: string; art: ReactNode; onOpen?: () => void }

/**
 * One day's games: a row of covers that shows as many as fit on one line; «Ver los N» opens it into a grid with all
 * of them, and below, the older games of that day as plain links.
 */
function DayGames({ tiles, links, total }: { tiles: Tile[]; links: Tile[]; total: number }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const [hidden, setHidden] = useState(0);
  // How many covers the closed row leaves out: those on the rows it hides.
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return undefined;
    const count = () => setHidden([...element.children].filter(child => (child as HTMLElement).offsetHeight === 0).length);
    count();
    const observer = new ResizeObserver(count);
    observer.observe(element);
    return () => observer.disconnect();
  }, [tiles.length]);
  // Al abrirla, los que estaban escondidos entran uno tras otro.
  const was = useRef(0);
  if (!open) was.current = hidden;
  useLayoutEffect(() => {
    const element = list.current;
    if (!open || !element || !motionOk() || !was.current) return undefined;
    const fresh = [...element.children].slice(element.children.length - was.current);
    const tween = gsap.fromTo(fresh, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: .45, ease: "power2.out", stagger: .04, clearProps: "opacity,transform" });
    return () => { tween.kill(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return <div className="ga-cal-games">
    <ul ref={list} className="ga-cal-strip" data-open={open || undefined}>
      {tiles.map(tile => <li key={tile.key}>
        <button type="button" className="ga-cal-tile" aria-label={t("selectGameAria", { name: tile.name })} onClick={tile.onOpen} disabled={!tile.onOpen}>
          <span className="ga-cal-cover">{tile.art}</span>
          <span className="ga-cal-name">{tile.name}</span>
        </button>
      </li>)}
    </ul>
    {open && links.length ? <section className="ga-cal-more">
      {tiles.length ? <h4 className="ga-cal-more-title">{t("newsMoreGames")}</h4> : null}
      <ul className="ga-cal-links">{links.map(link => <li key={link.key}>
        <button type="button" className="ga-cal-link" aria-label={t("selectGameAria", { name: link.name })} onClick={link.onOpen}>{link.name}</button>
      </li>)}</ul>
    </section> : null}
    {open || hidden || links.length ? <div className="ga-actions">
      <GaButton onClick={() => setOpen(value => !value)} aria-expanded={open}>{open ? t("newsShowLess") : t("newsShowAll", { count: total })}</GaButton>
    </div> : null}
  </div>;
}

/** The games of one download news item, read from the catalog: covers for the really new ones, links for the rest. */
function NewsDay({ item, onOpenGame }: { item: DownloadNews; onOpenGame: (game: CatalogGame) => void }) {
  const [games, setGames] = useState<CatalogGame[]>([]);
  const key = item.appIds.join(",");
  useEffect(() => {
    let alive = true;
    void queryCatalogCache({ app_ids: item.appIds, limit: item.appIds.length }).then(result => {
      if (!alive || !result) return;
      const order = new Map(item.appIds.map((id, index) => [id, index]));
      // A lookup by id skips the parental policy (catalogCache.ts), so the adult games are taken out here.
      const parental = parentalSearchFilters();
      setGames(result.items.filter(game => !parental.hideAdult || !gameIsAdult(game, parental.adultIncludesNudity)).sort((a, b) => (order.get(a.app_id ?? 0) ?? 0) - (order.get(b.app_id ?? 0) ?? 0)));
    }).catch(() => undefined);
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const { covers, links } = useMemo(() => splitNewsGames(games), [games]);
  const tile = (game: CatalogGame): Tile => ({ key: String(game.id), name: game.name, art: <SteamCover game={game} />, onOpen: () => onOpenGame(game) });
  // A day with only older games still shows a row: then they go as covers too.
  const shown = covers.length ? covers : links;
  return <DayGames tiles={shown.map(tile)} links={covers.length ? links.map(tile) : []} total={games.length || item.appIds.length} />;
}

/** What arrived once: its title, how many and from where, and its games. */
function DayGroup({ title, line, children }: { title: string; line?: string; children: ReactNode }) {
  return <section className="ga-cal-group">
    <header className="ga-cal-head">
      <h3 className="ga-cal-title">{title}</h3>
      {line ? <span className="ga-cal-line">{line}</span> : null}
    </header>
    {children}
  </section>;
}

/** One day on the calendar: its leaf on the line, and on the right everything that arrived that day, one group under the other. */
function DayRow({ date, leaf, children }: { date?: string; leaf?: ReactNode; children: ReactNode }) {
  const when = date ? new Date(`${date}T12:00:00`) : undefined;
  const today = when ? new Date().toDateString() === when.toDateString() : false;
  return <li className="ga-cal-day">
    {leaf ?? <GaCalendarLeaf date={when} today={today} />}
    <div className="ga-cal-body">{children}</div>
  </li>;
}

/**
 * **Juegos nuevos como un calendario** (Seba, 2026-12-15): cada día que llegaron juegos es una hoja de calendario sobre
 * una línea de tiempo, y a su derecha la fila de esos juegos, que se abre para verlos todos. Arriba lo más nuevo. Al
 * final, los juegos que Steam lanzó en los últimos 30 días. Sin novedades todavía, muestra un ejemplo con los juegos de
 * muestra y lo dice.
 */
export default function NewGamesCalendar({ games, onOpenGame }: { games: CatalogGame[]; onOpenGame: (game: CatalogGame) => void }) {
  const { t } = useI18n();
  const news = useNews().items;
  useEffect(() => { markNewsRead(); }, [news.length]);
  // The download news with where they came from (the catalog, a plugin, free on Steam), newest first.
  // Several arrivals on the same day share its leaf.
  const days = useMemo(() => {
    const byDate = new Map<string, DownloadNews[]>();
    for (const item of storedDownloadNews().filter(item => item.appIds.length).sort((a, b) => b.date.localeCompare(a.date)))
      byDate.set(item.date, [...(byDate.get(item.date) ?? []), item]);
    return [...byDate];
  },
  // eslint-disable-next-line react-hooks/exhaustive-deps
    [news]);
  const recent = useMemo(() => games
    .filter(game => game.release_date && Date.now() - Date.parse(game.release_date) < 30 * DAY && Date.parse(game.release_date) <= Date.now())
    .sort((a, b) => Date.parse(b.release_date ?? "") - Date.parse(a.release_date ?? "")), [games]);
  const title = (item: Pick<DownloadNews, "origin">) => t(item.origin === "steam_free" ? "freeSteamNewsTitle" : "newGamesDayTitle");

  // The days come in one after the other, down the line.
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const rows = root.current?.querySelectorAll(".ga-cal-day");
    if (!rows?.length || !motionOk()) return undefined;
    const tween = gsap.fromTo(rows, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .6, ease: "power3.out", stagger: .12, clearProps: "opacity,transform" });
    return () => { tween.kill(); };
  }, [days.length]);

  const sample = !days.length;
  const sampleDay = (offset: number) => new Date(Date.now() - offset * DAY).toISOString().slice(0, 10);
  const sampleTiles = (from: number, count: number): Tile[] => Array.from({ length: count }, (_, index) => {
    const game = SAMPLE_GAMES[(from + index) % SAMPLE_GAMES.length];
    return { key: `${from}-${index}`, name: game.name, art: <img src={game.cover} alt="" /> };
  });
  return <div className="ga-cal" ref={root}>
    {sample ? <p className="ga-hint ga-sample-note">{t("newGamesSampleNote")} <b>{t("smartSampleTag")}</b></p> : null}
    <ol className="ga-cal-days">
      {sample ? <>
        <DayRow date={sampleDay(0)}><DayGroup title={t("newGamesDayTitle")} line={downloadNewsLine(9, { origin: "catalog" })}><DayGames tiles={sampleTiles(0, 9)} links={[]} total={9} /></DayGroup></DayRow>
        <DayRow date={sampleDay(3)}><DayGroup title={t("freeSteamNewsTitle")} line={downloadNewsLine(2, { origin: "steam_free" })}><DayGames tiles={sampleTiles(4, 2)} links={[]} total={2} /></DayGroup></DayRow>
        <DayRow date={sampleDay(9)}><DayGroup title={t("newGamesDayTitle")} line={downloadNewsLine(5, { origin: "catalog" })}><DayGames tiles={sampleTiles(2, 5)} links={[]} total={5} /></DayGroup></DayRow>
      </> : days.map(([date, items]) => <DayRow key={date} date={date}>
        {items.map(item => <DayGroup key={item.id} title={title(item)} line={downloadNewsLine(item.appIds.length, item)}><NewsDay item={item} onOpenGame={onOpenGame} /></DayGroup>)}
      </DayRow>)}
      {recent.length ? <DayRow leaf={<GaCalendarLeaf band={t("newGamesLast")} big="30" under={t("newGamesDays")} />}>
        <DayGroup title={t("newsNewInCatalog")} line={t("newGamesRecentLine", { count: recent.length })}>
          <DayGames tiles={recent.map(game => ({ key: String(game.id), name: game.name, art: <SteamCover game={game} />, onOpen: () => onOpenGame(game) }))} links={[]} total={recent.length} />
        </DayGroup>
      </DayRow> : null}
    </ol>
  </div>;
}
