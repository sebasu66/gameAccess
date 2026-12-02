import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ThumbsDown, ThumbsUp, X } from "lucide-react";
import { GaButton, GaIconButton } from "./components/ga/Buttons";
import { featureArt } from "./components/ga/featureArt";
import { GaArticle } from "./components/ga/Magazine";
import { loadAiProfile, PREFERENCES_CHANGED_EVENT, PROFILE_TEXT_LIMIT, removeRating, saveAiProfile, type AiProfile } from "./aiProfile";
import { queryCatalogCache } from "./catalogCache";
import { useI18n } from "./i18n";
import { loadTasteNames, type Ratings } from "./tasteProfile";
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

/**
 * El perfil de gustos (Seba, 2026-11-30): la ilustración al centro; **flotando a su alrededor**, siguiendo su curva,
 * los juegos que gustan (izquierda) y los que no (derecha); y a cada costado, un texto libre con sus propias palabras.
 */
export default function TasteProfileScreen() {
  const { t } = useI18n();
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
  return <div className="ga-taste">
    <header className="ga-taste-head">
      <h1 className="ga-taste-page-title">{t("tasteTitle")}</h1>
      <p className="ga-taste-lead">{t("tasteLead")}</p>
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
    <div className="ga-taste-stage">
      {around(1)}
      <div className="ga-taste-center">{art ? <img className="ga-taste-art" src={art} alt="" draggable={false} /> : null}</div>
      {around(-1)}
      <div className="ga-taste-fields">
        {words(1)}
        {words(-1)}
      </div>
    </div>
    {all ? <GaArticle title={t(all === 1 ? "tasteLikes" : "tasteDislikes")} onClose={() => setAll(null)}>
      <ul className="ga-taste-all">{rows.filter(row => row.rating === all).map(row => <li key={row.id}>{item(row)}</li>)}</ul>
    </GaArticle> : null}
  </div>;
}
