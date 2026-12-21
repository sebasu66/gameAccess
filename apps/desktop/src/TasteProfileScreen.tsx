import TasteAffinity from "./TasteAffinity";
import { AXES, playerRadar, affinityOf } from "./tasteRadar";
import { mostPlayed } from "./steamPlaytime";
import { ago } from "./relativeTime";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ThumbsDown, ThumbsUp, X } from "lucide-react";
import { GaButton, GaIconButton } from "./components/ga/Buttons";
import { featureArt } from "./components/ga/featureArt";
import { GaArticle } from "./components/ga/Magazine";
import { describeForAi, tasteSignals } from "./aiSuggestions";
import { loadAiProfile, PREFERENCES_CHANGED_EVENT, PROFILE_TEXT_LIMIT, removeRating, saveAiProfile, type AiProfile } from "./aiProfile";
import { queryCatalogCache } from "./catalogCache";
import { useI18n } from "./i18n";
import { playedAsLikes } from "./steamPlaytime";
import { buildTasteProfile, loadTasteNames, type Ratings } from "./tasteProfile";
import { genreConceptIds, genreLabel, genreView } from "./libraryGenres";
import { useLibraryScan } from "./libraryScan";
import type { CatalogGame } from "./types";
import "./taste-profile.css";

const readRatings = (): Ratings => { try { return JSON.parse(localStorage.getItem("gameaccess:preferences") || "{}") as Ratings; } catch { return {}; } };
/** Cuántos juegos entran rodeando cada lado; el resto se ve en la lista completa. */
const AROUND = 7;
/** 500 characters take about seven lines: the field shows them all, not a slit. */
const WORDS_ROWS = 9;
const KIND_LABEL = { genre: "tasteKind_genre", tag: "tasteKind_tag", category: "tasteKind_category", developer: "tasteKind_developer" } as const;

type Row = { id: number; rating: 1 | -1; game?: CatalogGame; name: string };
type GenreBar = { id: string; label: string; count: number; share: number };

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


/** What a genre weighs in a game: its main genre (the first Steam lists) counts whole, the others only in part. */
const MAIN_WEIGHT = 1, SECONDARY_WEIGHT = .35;

/**
 * The genres of the games with one thumb, side by side. For each genre the thumbs it got are added up (main genre of a game
 * counts whole, a secondary one in part) and it goes to the side where most of that weight is: ten liked games of a genre plus
 * one disliked game that has it as a side genre is about 96% yes, not a tie. The bar is the weight, on one scale for both
 * columns; the figure is the share of that side. A game played for hours that the player never rated counts as a liked one in
 * proportion to its hours (steamPlaytime.ts), so the library says what a thumb has not.
 */
function genreBars(rows: Row[], limit = 5): { liked: GenreBar[]; avoided: GenreBar[]; top: number } {
  const yes = new Map<string, number>(), no = new Map<string, number>();
  for (const row of rows) {
    if (!row.game) continue;
    const side = row.rating === 1 ? yes : no;
    genreConceptIds(row.game.genres).forEach((id, index) => side.set(id, (side.get(id) ?? 0) + (index === 0 ? MAIN_WEIGHT : SECONDARY_WEIGHT)));
  }
  for (const played of playedAsLikes(readRatings())) {
    const genres = genreConceptIds(played.traits.filter(trait => trait.startsWith("genre:")).map(trait => trait.slice("genre:".length)));
    genres.forEach((id, index) => yes.set(id, (yes.get(id) ?? 0) + (index === 0 ? MAIN_WEIGHT : SECONDARY_WEIGHT) * played.weight));
  }
  const pick = (own: Map<string, number>, other: Map<string, number>) => [...own]
    .map(([id, weight]) => ({ id, label: genreLabel(id), count: weight, share: Math.round(weight / (weight + (other.get(id) ?? 0)) * 100) }))
    .filter(bar => bar.share > 50)
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)).slice(0, limit);
  const liked = pick(yes, no), avoided = pick(no, yes);
  return { liked, avoided, top: Math.max(1, ...liked.map(bar => bar.count), ...avoided.map(bar => bar.count)) };
}

/** A numbered section of the file: its number, its title, a rule, then what is known. */
function Section({ no, title, side, children }: { no: string; title: string; side?: "liked" | "disliked"; children: ReactNode }) {
  return <section className="ga-taste-sec" data-side={side}>
    <h3 className="ga-taste-sec-title"><b>{no}</b>{title}</h3>
    {children}
  </section>;
}

function Bars({ bars, top, empty }: { bars: GenreBar[]; top: number; empty: string }) {
  return bars.length ? <ul className="ga-taste-bars">
    {bars.map(bar => <li key={bar.id} style={{ "--ga-taste-bar": (bar.count / top).toFixed(3) } as CSSProperties}><span>{bar.label}</span><i aria-hidden="true" /><b>{bar.share}%</b></li>)}
  </ul> : <p className="ga-hint">{empty}</p>;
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
  // The two texts are a draft until "Save changes": what is saved is what goes to the AI.
  const [saved, setSaved] = useState<AiProfile>(profile);
  const dirty = profile.positive !== saved.positive || profile.negative !== saved.negative;
  const update = (patch: Partial<AiProfile>) => setProfile({ ...profile, ...patch });
  const save = () => { saveAiProfile(profile); setSaved(profile); };
  const rows = useRatedGames();
  const [source, setSource] = useState(-1);
  const [selected, select] = useState<Row | null>(null);
  const radar = playerRadar();
  const names = loadTasteNames();
  const art = featureArt("perfil-gustos");

  const item = (row: Row) => <>
    {row.game?.capsule_image || row.game?.header_image ? <img className="ga-taste-thumb" src={row.game.capsule_image ?? row.game.header_image ?? ""} alt="" loading="lazy" draggable={false} /> : <span className="ga-taste-thumb" aria-hidden="true" />}
    <span className="ga-taste-name" title={row.name}>{row.name}</span>
    <GaIconButton className="ga-taste-remove" icon={<X size={14} aria-hidden="true" />} label={t("aiProfileRemove", { name: row.name })} onClick={() => removeRating(row.id)} />
  </>;

  const words = (value: 1 | -1) => {
    const liked = value === 1;
    const field = liked ? "positive" : "negative";
    return <label className="ga-taste-words ga-path-control" data-side={liked ? "liked" : "disliked"}>
      <span className="ga-taste-title">{liked ? <ThumbsUp aria-hidden="true" /> : <ThumbsDown aria-hidden="true" />}{t(liked ? "tasteLikes" : "tasteDislikes")}</span>
      <textarea rows={WORDS_ROWS} maxLength={PROFILE_TEXT_LIMIT} value={profile[field]} placeholder={t(liked ? "aiProfilePositiveHint" : "aiProfileNegativeHint")} onChange={event => update({ [field]: event.target.value })} />
      <span className="ga-hint ga-taste-count">{profile[field].length} / {PROFILE_TEXT_LIMIT}</span>
    </label>;
  };

  const around = (value: 1 | -1) => {
    const liked = value === 1;
    const games = rows.filter(row => row.rating === value);
    const shown = games.slice(0, AROUND);
    return <div className="ga-taste-around" data-side={liked ? "liked" : "disliked"}>
      <ul aria-label={t(liked ? "aiProfileLiked" : "aiProfileDisliked")}>
        {shown.map((row, index) => <li key={row.id} style={arc(index, shown.length)}>
          <button type="button" className="ga-cloud-cover" title={row.name} onClick={() => row.game && affinityOf(row.game) ? select(row) : setAll(value)}>
            {row.game?.capsule_image || row.game?.header_image ? <img src={row.game.capsule_image || row.game.header_image || ""} alt={row.name}/> : row.name}
          </button></li>)}
      </ul>
      {games.length > shown.length ? <GaButton className="ga-taste-more" onClick={() => setAll(value)}>{t("tasteMore", { n: games.length - shown.length })}</GaButton> : null}
    </div>;
  };

  const liked = rows.filter(row => row.rating === 1).length, disliked = rows.length - liked;
  const taste = useMemo(() => buildTasteProfile(readRatings(), rows.flatMap(row => row.game ? [row.game] : [])), [rows]);
  const genres = useMemo(() => genreBars(rows), [rows]);
  // "casual" is a genre and also a Steam tag: one chip per name, with the kinds it came from.
  const traits = useMemo(() => {
    const byName = new Map<string, { key: string; label: string; weight: number; kinds: string[] }>();
    for (const trait of taste.traits) {
      const name = trait.label.trim().toLowerCase(), kind = trait.key.slice(0, trait.key.indexOf(":"));
      const found = byName.get(name);
      // A genre is shown in the app's language, like everywhere else; tags and the rest have no translation.
      const label = kind === "genre" ? genreView(trait.label)?.label ?? trait.label : trait.label;
      if (found) { if (!found.kinds.includes(kind)) found.kinds.push(kind); } else byName.set(name, { ...trait, label, kinds: [kind] });
    }
    return [...byName.values()].slice(0, 8);
  }, [taste]);
  const context = useMemo(() => describeForAi(tasteSignals(readRatings(), undefined, undefined, undefined, saved)), [saved, rows]);
  // What was really started from Game Access: how many times and when last (the hours are not measured).
  const played = useMemo(() => scan.games.filter(game => (game.plays ?? 0) > 0).sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0)), [scan.games]);
  const owned = scan.games.length;
  const mostPlays = Math.max(1, ...played.map(game => game.plays ?? 0));
  return <div className="ga-taste">
    <header className="ga-taste-head">
      <div className="ga-taste-head-text">
        <h1 className="ga-taste-page-title">{art && <img className="ga-profile-avatar" src={art} alt="" />} {t("tasteTitle")}</h1>
      </div>
      <p className="ga-taste-lead">{t("tasteLead")}</p>
      <dl className="ga-taste-vitals">
        <div><dt>{t("tasteMarked")}</dt><dd>{rows.length}</dd></div>
        <div><dt>{t("tasteInLibrary")}</dt><dd>{owned}</dd></div>
      </dl>
    </header>
    <div className="ga-stack">
        <div className="ga-taste-ringrow"><div className="ga-taste-ringgrid">
          {around(1)}
          <figure className="ga-taste-center">
            <TasteAffinity />
            <figcaption className="ga-taste-caption"><span data-side="liked"><ThumbsUp aria-hidden="true" />{liked}</span><span data-side="disliked"><ThumbsDown aria-hidden="true" />{disliked}</span></figcaption>
          </figure>
          {around(-1)}
        </div></div>
      <p className="ga-hint">{t("tasteBalance")}</p>
      <div className="ga-actions ga-profile-legend">{AXES.map((axis,i) => <span key={axis.id}>
        <img src={"/ga/generos/group-" + axis.id + ".svg"} alt="" /> {t(axis.label)} · {radar.known[i] ? Math.round(radar.userValues[i]*100)+"%" : t("tasteNoData")}
      </span>)}</div>
      <h2 className="ga-heading">{t("tasteHelpTitle")}</h2>
      <div className="ga-actions ga-profile-tabs">{([ "tasteMarked", "tasteInLibrary", "tasteHistory", "tasteWords" ] as const).map((key,i) =>
        <GaButton key={key} aria-expanded={source === i} onClick={() => setSource(source === i ? -1 : i)}>{t(key)} {source === i ? "⌃" : "⌄"}</GaButton>)}</div>
      {source === 0 && <div className="ga-taste-fields">{([1,-1] as const).map(side => <div key={side}>
        <h3 className="ga-heading">{t(side === 1 ? "tasteLikes" : "tasteDislikes")}</h3>
        <ul className="ga-taste-all">{rows.filter(row => row.rating === side).map(row => <li key={row.id}>{item(row)}</li>)}</ul>
      </div>)}</div>}
      {source === 1 && <ul>{scan.games.map((g,i) => <li key={i}>{g.name} · {t(g.installed ? "tasteInstalled" : "tasteMissing")}</li>)}</ul>}
      {source === 2 && <div className="ga-taste-fields">
        <Section no="05" title={t("tasteActivity")}>
          <p className="ga-hint">{t("tasteActivityNote")}</p>
          {played.length ? <ul className="ga-taste-played">
            {played.map(game => <li key={game.folder || game.name} style={{ "--ga-taste-bar": ((game.plays ?? 0) / mostPlays).toFixed(3) } as CSSProperties}>
              <span>{game.name}</span><i aria-hidden="true" /><b>{t("tastePlays", { n: game.plays ?? 0 })}</b><small>{ago(game.last_played, locale) ?? ""}</small>
            </li>)}
          </ul> : <p className="ga-hint">{t("tasteActivityEmpty")}</p>}
        </Section>
        <Section no="" title="Steam"><ul>{mostPlayed(Infinity).map(g => <li key={g.app_id}>{names[g.app_id] || scan.games.find(row => row.app_id === g.app_id)?.name || g.app_id} · {g.hours} h</li>)}</ul></Section>
      </div>}
      {source === 3 && <>
        <div className="ga-taste-fields">
          {words(1)}
          {words(-1)}
        </div>
        <div className="ga-taste-save">
          <GaButton variant="primary" onClick={save} disabled={!dirty}>{t("tasteSave")}</GaButton>
          <span className="ga-hint" role="status">{dirty ? t("tasteUnsaved") : t("tasteSaved")}</span>
        </div>
      </>}
        <details className="ga-disclosure ga-taste-context">
          <summary>{t("tasteContext")}</summary>
          <p className="ga-hint">{t("tasteContextNote")}</p>
          <pre className="ga-taste-context-text">{context || t("tasteContextEmpty")}</pre>
        </details>
      <details className="ga-disclosure"><summary>{t("tasteTraits")}</summary>
        <Section no="01" title={t("tasteHelpTitle")}>
          <p className="ga-hint">{t("tasteHow")}</p>
          <ol className="ga-taste-steps">
            <li>{t("tasteStep1")}</li>
            <li>{t("tasteStep2")}</li>
            <li>{t("tasteStep3")}</li>
          </ol>
        </Section>
        <Section no="02" title={t("tasteTraits")}>
          <p className="ga-hint">{t("tasteTraitsNote")}</p>
          {traits.length ? <ul className="ga-taste-traits">{traits.map(trait => <li key={trait.key} data-side={trait.weight > 0 ? "liked" : "disliked"} title={trait.kinds.map(kind => t(KIND_LABEL[kind as keyof typeof KIND_LABEL])).join(" · ")}>{trait.label}<small>{trait.kinds.map(kind => t(KIND_LABEL[kind as keyof typeof KIND_LABEL])).join(" · ")}</small></li>)}</ul> : <p className="ga-hint">{t("tasteTraitsEmpty")}</p>}
        </Section>
        <Section no="03" title={t("tasteGenresLiked")} side="liked"><Bars bars={genres.liked} top={genres.top} empty={t("tasteNoData")} /></Section>
        <Section no="04" title={t("tasteGenresAvoided")} side="disliked"><Bars bars={genres.avoided} top={genres.top} empty={t("tasteNoData")} /></Section>
      </details>
    </div>
    {selected?.game && <GaArticle title={selected.name} onClose={() => select(null)}><div className="ga-profile-preview"><TasteAffinity game={selected.game}/></div></GaArticle>}
    {all ? <GaArticle title={t(all === 1 ? "tasteLikes" : "tasteDislikes")} onClose={() => setAll(null)}>
      <ul className="ga-taste-all">{rows.filter(row => row.rating === all).map(row => <li key={row.id}>{item(row)}</li>)}</ul>
    </GaArticle> : null}
  </div>;
}
