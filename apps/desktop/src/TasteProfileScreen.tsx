import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ThumbsDown, ThumbsUp, X } from "lucide-react";
import { GaButton, GaIconButton } from "./components/ga/Buttons";
import { featureArt } from "./components/ga/featureArt";
import { GaArticle } from "./components/ga/Magazine";
import { loadAiProfile, PREFERENCES_CHANGED_EVENT, PROFILE_TEXT_LIMIT, removeRating, saveAiProfile, type AiProfile } from "./aiProfile";
import { queryCatalogCache } from "./catalogCache";
import { useI18n } from "./i18n";
import { buildTasteProfile, loadTasteNames, type Ratings } from "./tasteProfile";
import { genreConceptIds, genreLabel } from "./libraryGenres";
import { useLibraryScan } from "./libraryScan";
import type { CatalogGame } from "./types";
import "./taste-profile.css";

const readRatings = (): Ratings => { try { return JSON.parse(localStorage.getItem("gameaccess:preferences") || "{}") as Ratings; } catch { return {}; } };
/** Cuántos juegos entran rodeando cada lado; el resto se ve en la lista completa. */
const AROUND = 7;

type Row = { id: number; rating: 1 | -1; game?: CatalogGame; name: string };

/** Los juegos con pulgar, con su nombre y, si está en el catálogo, su ficha para la miniatura. */
function useRatedGames(): Row[] {
  const [ratings, setRatings] = useState(readRatings);
  const [games, setGames] = useState<Map<number, CatalogGame>>(new Map());
  useEffect(() => {
    const reread = () => setRatings(readRatings());
    window.addEventListener(PREFERENCES_CHANGED_EVENT, reread);
    return () => window.removeEventListener(PREFERENCES_CHANGED_EVENT, reread);
  }, []);
  useEffect(() => {
    const ids = Object.keys(ratings).map(Number).filter(id => id > 0);
    if (!ids.length) return;
    let alive = true;
    void queryCatalogCache({ game_ids: ids, limit: ids.length })
      .then(result => { if (alive) setGames(new Map(result.items.map(game => [game.id, game]))); })
      .catch(() => undefined);
    return () => { alive = false; };
    // Se buscan una vez: sacar uno solo lo quita de su lado.
  }, []);
  const names = useMemo(() => loadTasteNames(), []);
  return useMemo(() => Object.entries(ratings)
    .map(([key, rating]) => { const id = Number(key); const game = games.get(id); return { id, rating: rating as 1 | -1, game, name: game?.name ?? names[id] ?? "" }; })
    .filter(row => row.name && (row.rating === 1 || row.rating === -1))
    .sort((a, b) => a.name.localeCompare(b.name)), [ratings, games, names]);
}

/** Dónde cae cada renglón para seguir la curva del círculo: su altura (-1 a 1) y cuánto se mete hacia él. */
const arc = (index: number, count: number): CSSProperties => {
  const y = count === 1 ? 0 : (index / (count - 1) * 2 - 1) * Math.min(.82, .2 * (count - 1));
  return { "--ga-taste-y": y.toFixed(3), "--ga-taste-in": (1 - Math.sqrt(1 - y * y)).toFixed(3) } as CSSProperties;
};


/** The genres that weigh most among the games with one thumb: label and how many of those games have it. */
function genreBars(rows: Row[], value: 1 | -1, limit = 5): Array<{ id: string; label: string; count: number }> {
  const counts = new Map<string, number>();
  for (const row of rows) if (row.rating === value && row.game) for (const id of genreConceptIds(row.game.genres)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([id, count]) => ({ id, label: genreLabel(id), count }));
}

/** A plate of the file: a title and what is known, nothing more. `node` marks it for the lines that join it to the profile. */
function Plate({ title, node, side, children }: { title: string; node: string; side?: "liked" | "disliked"; children: ReactNode }) {
  return <section className="ga-taste-plate" data-node={node} data-side={side}>
    <h3 className="ga-taste-plate-title">{title}</h3>
    {children}
  </section>;
}

function Bars({ bars, empty }: { bars: Array<{ id: string; label: string; count: number }>; empty: string }) {
  const top = Math.max(1, ...bars.map(bar => bar.count));
  return bars.length ? <ul className="ga-taste-bars">
    {bars.map(bar => <li key={bar.id} style={{ "--ga-taste-bar": (bar.count / top).toFixed(3) } as CSSProperties}><span>{bar.label}</span><i aria-hidden="true" /><b>{bar.count}</b></li>)}
  </ul> : <p className="ga-hint">{empty}</p>;
}

/** The lines of the file: from the profile's picture to the plates it explains, drawn from where each one really is. */
function useDossierLines(stage: React.RefObject<HTMLElement>, depends: unknown) {
  const [lines, setLines] = useState<Array<{ key: string; side: string; d: string; start: [number, number]; end: [number, number] }>>([]);
  useLayoutEffect(() => {
    const box = stage.current;
    if (!box) return undefined;
    const draw = () => {
      const area = box.getBoundingClientRect();
      const ring = box.querySelector<HTMLElement>(".ga-taste-art")?.getBoundingClientRect();
      if (!ring) { setLines([]); return; }
      const cx = ring.left + ring.width / 2 - area.left, cy = ring.top + ring.height / 2 - area.top, r = ring.width / 2;
      const next: typeof lines = [];
      box.querySelectorAll<HTMLElement>(".ga-taste-plate[data-side]").forEach(plate => {
        const rect = plate.getBoundingClientRect(), side = plate.dataset.side as string, sign = side === "liked" ? -1 : 1;
        const sx = cx + sign * r * .72, sy = cy + r * .72;
        const ex = side === "liked" ? rect.right - area.left - 28 : rect.left - area.left + 28, ey = rect.top - area.top;
        const turn = ey - 14;
        next.push({ key: side, side, d: `M${sx} ${sy} L${sx} ${turn} L${ex} ${turn} L${ex} ${ey}`, start: [sx, sy], end: [ex, ey] });
      });
      setLines(next);
    };
    draw();
    const watch = new ResizeObserver(draw);
    watch.observe(box);
    return () => watch.disconnect();
  }, [stage, depends]);
  return lines;
}

/** "3 days ago" in the player's language, from a "2026-10-16 18:02:00" date. */
function ago(iso: string | undefined, locale: string): string | null {
  const when = iso ? Date.parse(iso.replace(" ", "T")) : NaN;
  if (!Number.isFinite(when)) return null;
  const days = Math.round((when - Date.now()) / 86400000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (Math.abs(days) >= 365) return format.format(Math.round(days / 365), "year");
  if (Math.abs(days) >= 30) return format.format(Math.round(days / 30), "month");
  return format.format(days, "day");
}

/**
 * El perfil de gustos (Seba, 2026-11-30): la ilustración al centro; **flotando a su alrededor**, siguiendo su curva,
 * los juegos que gustan (izquierda) y los que no (derecha); y a cada costado, un texto libre con sus propias palabras.
 */
export default function TasteProfileScreen() {
  const { t, locale } = useI18n();
  const stage = useRef<HTMLDivElement>(null);
  const scan = useLibraryScan();
  const [profile, setProfile] = useState<AiProfile>(loadAiProfile);
  const [all, setAll] = useState<1 | -1 | null>(null);
  const update = (patch: Partial<AiProfile>) => { const next = { ...profile, ...patch }; setProfile(next); saveAiProfile(next); };
  const rows = useRatedGames();
  const art = featureArt("perfil-gustos");

  const item = (row: Row) => <>
    <span className="ga-taste-name">{row.name}</span>
    <GaIconButton className="ga-taste-remove" icon={<X size={14} aria-hidden="true" />} label={t("aiProfileRemove", { name: row.name })} onClick={() => removeRating(row.id)} />
  </>;

  const words = (value: 1 | -1) => {
    const liked = value === 1;
    const field = liked ? "positive" : "negative";
    return <label className="ga-taste-words ga-path-control" data-side={liked ? "liked" : "disliked"}>
      <span className="ga-taste-title">{liked ? <ThumbsUp aria-hidden="true" /> : <ThumbsDown aria-hidden="true" />}{t(liked ? "tasteLikes" : "tasteDislikes")}</span>
      <textarea rows={2} maxLength={PROFILE_TEXT_LIMIT} value={profile[field]} placeholder={t(liked ? "aiProfilePositiveHint" : "aiProfileNegativeHint")} onChange={event => update({ [field]: event.target.value })} />
      <span className="ga-hint ga-taste-count">{profile[field].length} / {PROFILE_TEXT_LIMIT}</span>
    </label>;
  };

  const around = (value: 1 | -1) => {
    const liked = value === 1;
    const games = rows.filter(row => row.rating === value);
    const shown = games.slice(0, AROUND);
    return <div className="ga-taste-around" data-side={liked ? "liked" : "disliked"}>
      <ul aria-label={t(liked ? "aiProfileLiked" : "aiProfileDisliked")}>
        {shown.map((row, index) => <li key={row.id} style={arc(index, shown.length)}>{item(row)}</li>)}
      </ul>
      {games.length > shown.length ? <GaButton className="ga-taste-more" onClick={() => setAll(value)}>{t("tasteMore", { n: games.length - shown.length })}</GaButton> : null}
    </div>;
  };

  const liked = rows.filter(row => row.rating === 1).length, disliked = rows.length - liked;
  const taste = useMemo(() => buildTasteProfile(readRatings(), rows.flatMap(row => row.game ? [row.game] : [])), [rows]);
  const confidence = Math.round(taste.certainty * 100);
  const likedBars = useMemo(() => genreBars(rows, 1), [rows]), avoidedBars = useMemo(() => genreBars(rows, -1), [rows]);
  const traits = taste.traits.slice(0, 6);
  // What was really started from Game Access: how many times and when last (the hours are not measured).
  const played = useMemo(() => scan.games.filter(game => (game.plays ?? 0) > 0).sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0)).slice(0, 6), [scan.games]);
  const owned = scan.games.filter(game => game.installed).length;
  const mostPlays = Math.max(1, ...played.map(game => game.plays ?? 0));
  const lines = useDossierLines(stage, `${rows.length}:${played.length}:${traits.length}`);
  return <div className="ga-taste">
    <header className="ga-taste-head">
      <div className="ga-taste-head-text">
        <span className="ga-taste-kicker">{t("tasteKicker")}</span>
        <h1 className="ga-taste-page-title">{t("tasteTitle")}</h1>
        <p className="ga-taste-lead">{t("tasteLead")}</p>
      </div>
      <dl className="ga-taste-vitals">
        <div><dt>{t("tasteConfidence")}</dt><dd>{confidence} %</dd><i className="ga-taste-meter" aria-hidden="true" style={{ "--ga-taste-fill": `${confidence}%` } as CSSProperties} /></div>
        <div><dt>{t("tasteMarked")}</dt><dd>{rows.length}</dd></div>
        <div><dt>{t("tasteInLibrary")}</dt><dd>{owned}</dd></div>
      </dl>
    </header>
    <aside className="ga-taste-help">
      <h2 className="ga-taste-help-title">{t("tasteHelpTitle")}</h2>
      <p className="ga-hint">{t("tasteHow")}</p>
      <ol className="ga-taste-steps">
        <li>{t("tasteStep1")}</li>
        <li>{t("tasteStep2")}</li>
        <li>{t("tasteStep3")}</li>
      </ol>
      <p className="ga-taste-counts"><span data-side="liked"><ThumbsUp aria-hidden="true" />{liked}</span><span data-side="disliked"><ThumbsDown aria-hidden="true" />{disliked}</span></p>
    </aside>
    <div className="ga-taste-stage" ref={stage}>
      <svg className="ga-taste-lines" aria-hidden="true">
        {lines.map(line => <g key={line.key} data-side={line.side}><path d={line.d} /><circle cx={line.start[0]} cy={line.start[1]} r="4" /><circle cx={line.end[0]} cy={line.end[1]} r="4" /></g>)}
      </svg>
      {around(1)}
      <div className="ga-taste-center">{art ? <img className="ga-taste-art" src={art} alt="" draggable={false} /> : null}</div>
      {around(-1)}
      <Plate title={t("tasteGenresLiked")} node="liked" side="liked"><Bars bars={likedBars} empty={t("tasteNoData")} /></Plate>
      <div className="ga-taste-fields">
        {words(1)}
        {words(-1)}
      </div>
      <Plate title={t("tasteGenresAvoided")} node="avoided" side="disliked"><Bars bars={avoidedBars} empty={t("tasteNoData")} /></Plate>
      <Plate title={t("tasteTraits")} node="traits">
        {traits.length ? <ul className="ga-taste-traits">{traits.map(trait => <li key={trait.key} data-side={trait.weight > 0 ? "liked" : "disliked"}>{trait.label}</li>)}</ul> : <p className="ga-hint">{t("tasteTraitsEmpty")}</p>}
      </Plate>
      <Plate title={t("tasteActivity")} node="activity">
        <p className="ga-hint">{t("tasteActivityNote")}</p>
        {played.length ? <ul className="ga-taste-played">
          {played.map(game => <li key={game.folder || game.name} style={{ "--ga-taste-bar": ((game.plays ?? 0) / mostPlays).toFixed(3) } as CSSProperties}>
            <span>{game.name}</span><i aria-hidden="true" /><b>{t("tastePlays", { n: game.plays ?? 0 })}</b><small>{ago(game.last_played, locale) ?? ""}</small>
          </li>)}
        </ul> : <p className="ga-hint">{t("tasteActivityEmpty")}</p>}
      </Plate>
    </div>
    {all ? <GaArticle title={t(all === 1 ? "tasteLikes" : "tasteDislikes")} onClose={() => setAll(null)}>
      <ul className="ga-taste-all">{rows.filter(row => row.rating === all).map(row => <li key={row.id}>{item(row)}</li>)}</ul>
    </GaArticle> : null}
  </div>;
}
