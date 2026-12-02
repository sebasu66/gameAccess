import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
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
import { importSteamWishlist } from "./steamWishlist";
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
  // The table has AROUND fixed rows; the games sit in the middle ones, each row at its own height of the circle.
  const slot = Math.floor((AROUND - count) / 2) + index;
  const y = ((slot + .5) / AROUND * 2 - 1) * .96;
  return { "--ga-taste-slot": slot + 1, "--ga-taste-in": (1 - Math.sqrt(1 - y * y)).toFixed(3) } as CSSProperties;
};


/** The genres that weigh most among the games with one thumb: label and how many of those games have it. */
function genreBars(rows: Row[], value: 1 | -1, limit = 5): Array<{ id: string; label: string; count: number }> {
  const counts = new Map<string, number>();
  for (const row of rows) if (row.rating === value && row.game) for (const id of genreConceptIds(row.game.genres)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([id, count]) => ({ id, label: genreLabel(id), count }));
}

/** A numbered section of the file: its number, its title, a rule, then what is known. */
function Section({ no, title, side, children }: { no: string; title: string; side?: "liked" | "disliked"; children: ReactNode }) {
  return <section className="ga-taste-sec" data-side={side}>
    <h3 className="ga-taste-sec-title"><b>{no}</b>{title}</h3>
    {children}
  </section>;
}

function Bars({ bars, empty }: { bars: Array<{ id: string; label: string; count: number }>; empty: string }) {
  const top = Math.max(1, ...bars.map(bar => bar.count));
  return bars.length ? <ul className="ga-taste-bars">
    {bars.map(bar => <li key={bar.id} style={{ "--ga-taste-bar": (bar.count / top).toFixed(3) } as CSSProperties}><span>{bar.label}</span><i aria-hidden="true" /><b>{bar.count}</b></li>)}
  </ul> : <p className="ga-hint">{empty}</p>;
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
 * El perfil de gustos (Seba, 2026-11-30): la ilustración al centro; a sus lados, **tablas** con los juegos que gustan
 * (izquierda) y los que no (derecha), cuyo borde interior sigue la curva del círculo; debajo, dos paneles con sus
 * propias palabras sobre lo que le gusta y lo que no.
 */
export default function TasteProfileScreen() {
  const { t, locale } = useI18n();
  const scan = useLibraryScan();
  const [profile, setProfile] = useState<AiProfile>(loadAiProfile);
  const [all, setAll] = useState<1 | -1 | null>(null);
  const update = (patch: Partial<AiProfile>) => { const next = { ...profile, ...patch }; setProfile(next); saveAiProfile(next); };
  const rows = useRatedGames();
  const [wishlist, setWishlist] = useState<string>("");
  const [reading, setReading] = useState(false);
  const importWishlist = async () => {
    setReading(true); setWishlist("");
    try {
      const done = await importSteamWishlist();
      setWishlist(done.empty === done.accounts && !done.added ? t("tasteWishlistEmpty") : t("tasteWishlistDone", { added: done.added, kept: done.kept, missing: done.missing }));
    } catch (error) { setWishlist(t(error instanceof Error && error.message === "no_steam_accounts" ? "tasteWishlistNone" : "tasteWishlistFail")); }
    finally { setReading(false); }
  };
  const art = featureArt("perfil-gustos");

  const item = (row: Row) => <>
    {row.game?.capsule_image || row.game?.header_image ? <img className="ga-taste-thumb" src={row.game.capsule_image ?? row.game.header_image ?? ""} alt="" loading="lazy" draggable={false} /> : <span className="ga-taste-thumb" aria-hidden="true" />}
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
  const traits = taste.traits.slice(0, 8);
  // What was really started from Game Access: how many times and when last (the hours are not measured).
  const played = useMemo(() => scan.games.filter(game => (game.plays ?? 0) > 0).sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0)).slice(0, 5), [scan.games]);
  const owned = scan.games.filter(game => game.installed).length;
  const mostPlays = Math.max(1, ...played.map(game => game.plays ?? 0));
  return <div className="ga-taste">
    <header className="ga-taste-head">
      <div className="ga-taste-head-text">
        <span className="ga-taste-kicker">{t("tasteKicker")}</span>
        <h1 className="ga-taste-page-title">{t("tasteTitle")}</h1>
      </div>
      <p className="ga-taste-lead">{t("tasteLead")}</p>
      <dl className="ga-taste-vitals">
        <div><dt>{t("tasteConfidence")}</dt><dd>{confidence} %</dd><i className="ga-taste-meter" aria-hidden="true" style={{ "--ga-taste-fill": `${confidence}%` } as CSSProperties} /></div>
        <div><dt>{t("tasteMarked")}</dt><dd>{rows.length}</dd></div>
        <div><dt>{t("tasteInLibrary")}</dt><dd>{owned}</dd></div>
      </dl>
    </header>
    <div className="ga-taste-body">
      <div className="ga-taste-col">
        <Section no="01" title={t("tasteHelpTitle")}>
          <p className="ga-hint">{t("tasteHow")}</p>
          <ol className="ga-taste-steps">
            <li>{t("tasteStep1")}</li>
            <li>{t("tasteStep2")}</li>
            <li>{t("tasteStep3")}</li>
          </ol>
        </Section>
        <Section no="02" title={t("tasteTraits")}>
          {traits.length ? <ul className="ga-taste-traits">{traits.map(trait => <li key={trait.key} data-side={trait.weight > 0 ? "liked" : "disliked"}>{trait.label}</li>)}</ul> : <p className="ga-hint">{t("tasteTraitsEmpty")}</p>}
        </Section>
        <Section no="03" title={t("tasteGenresLiked")} side="liked"><Bars bars={likedBars} empty={t("tasteNoData")} /></Section>
      </div>
      <div className="ga-taste-file">
        <div className="ga-taste-ringrow"><div className="ga-taste-ringgrid">
          {around(1)}
          <figure className="ga-taste-center">
            {art ? <img className="ga-taste-art" src={art} alt="" draggable={false} /> : null}
            <figcaption className="ga-taste-caption"><span data-side="liked"><ThumbsUp aria-hidden="true" />{liked}</span><span data-side="disliked"><ThumbsDown aria-hidden="true" />{disliked}</span></figcaption>
          </figure>
          {around(-1)}
        </div></div>
        <div className="ga-taste-fields">
          {words(1)}
          {words(-1)}
        </div>
        <div className="ga-taste-import">
          <GaButton onClick={() => void importWishlist()} disabled={reading}>{t(reading ? "tasteWishlistBusy" : "tasteWishlist")}</GaButton>
          {wishlist ? <p className="ga-hint" role="status">{wishlist}</p> : null}
        </div>
      </div>
      <div className="ga-taste-col">
        <Section no="04" title={t("tasteGenresAvoided")} side="disliked"><Bars bars={avoidedBars} empty={t("tasteNoData")} /></Section>
        <Section no="05" title={t("tasteActivity")}>
          <p className="ga-hint">{t("tasteActivityNote")}</p>
          {played.length ? <ul className="ga-taste-played">
            {played.map(game => <li key={game.folder || game.name} style={{ "--ga-taste-bar": ((game.plays ?? 0) / mostPlays).toFixed(3) } as CSSProperties}>
              <span>{game.name}</span><i aria-hidden="true" /><b>{t("tastePlays", { n: game.plays ?? 0 })}</b><small>{ago(game.last_played, locale) ?? ""}</small>
            </li>)}
          </ul> : <p className="ga-hint">{t("tasteActivityEmpty")}</p>}
        </Section>
      </div>
    </div>
    {all ? <GaArticle title={t(all === 1 ? "tasteLikes" : "tasteDislikes")} onClose={() => setAll(null)}>
      <ul className="ga-taste-all">{rows.filter(row => row.rating === all).map(row => <li key={row.id}>{item(row)}</li>)}</ul>
    </GaArticle> : null}
  </div>;
}
