import { useEffect, useMemo, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { GaButton } from "./components/ga/Buttons";
import { featureArt } from "./components/ga/featureArt";
import { GaArticle } from "./components/ga/Magazine";
import PageHead from "./components/ga/PageHead";
import { GaSourceTabs } from "./components/ga/SourceTabs";
import { GaTasteOrbit, ORBIT_PLACES, type OrbitGame } from "./components/ga/TasteOrbit";
import { loadAiProfile, PREFERENCES_CHANGED_EVENT, PROFILE_TEXT_LIMIT, removeRating, restoreRating, saveAiProfile, type AiProfile } from "./aiProfile";
import { queryCatalogCache } from "./catalogCache";
import { useI18n } from "./i18n";
import { useLibraryScan } from "./libraryScan";
import { ago } from "./relativeTime";
import { mostPlayed } from "./steamPlaytime";
import { useSteamIcons } from "./steamIcons";
import TasteAffinity from "./TasteAffinity";
import { gameTraits, loadTasteNames, loadTraits, rememberTasteGame, type Ratings } from "./tasteProfile";
import { AXES, affinityOfTraits } from "./tasteRadar";
import { SAMPLE_GAMES } from "./sampleGames";
import type { CatalogGame } from "./types";
import "./taste-profile.css";

const readRatings = (): Ratings => { try { return JSON.parse(localStorage.getItem("gameaccess:preferences") || "{}") as Ratings; } catch { return {}; } };

type Row = { id: number; rating: 1 | -1; game?: CatalogGame; name: string; icon?: string };

/** The games with a thumb, with their name, their catalog entry when there is one and their icon. */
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
      .then(result => {
        if (!alive) return;
        // A game rated before the catalog had its genres says nothing to the profile: keep them now that they are known.
        const kept = loadTraits();
        for (const game of result.items) if (game.genres?.length && !kept[game.id]?.some(trait => trait.startsWith("genre:"))) rememberTasteGame(game);
        setGames(new Map(result.items.map(game => [game.id, game])));
      })
      .catch(() => undefined);
    return () => { alive = false; };
    // Looked up once: taking a mark off only removes the game from its side.
  }, []);
  const names = useMemo(() => loadTasteNames(), []);
  const rows = useMemo(() => Object.entries(ratings)
    .map(([key, rating]) => { const id = Number(key); const game = games.get(id); return { id, rating: rating as 1 | -1, game, name: game?.name ?? names[id] ?? "" }; })
    .filter(row => row.name && (row.rating === 1 || row.rating === -1))
    .sort((a, b) => a.name.localeCompare(b.name)), [ratings, games, names]);
  const appId = (row: (typeof rows)[number]) => row.game?.app_id ?? row.id;
  const icons = useSteamIcons(rows.map(appId));
  return rows.map(row => ({ ...row, icon: icons[appId(row)] ?? (row.game?.capsule_image || row.game?.header_image || undefined) }));
}

/**
 * The taste profile: the radar with the liked and disliked games orbiting it, and under it the four sources it comes from,
 * one open at a time (marks, library, play history and the player's own words).
 */
export default function TasteProfileScreen() {
  const { t, locale } = useI18n();
  const scan = useLibraryScan();
  const rows = useRatedGames();
  // The two texts are a draft until "Save changes": what is saved is what goes to the AI.
  const [saved, setSaved] = useState<AiProfile>(loadAiProfile);
  const [draft, setDraft] = useState<AiProfile>(saved);
  const dirty = draft.positive !== saved.positive || draft.negative !== saved.negative;
  const [source, setSource] = useState(-1);
  const [selected, select] = useState<Row | null>(null);
  const [hovered, hover] = useState("");
  const [removed, setRemoved] = useState<Array<{ id: number; rating: 1 | -1 }>>([]);
  const words = useRef<HTMLTextAreaElement>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing || source !== 3) return;
    words.current?.focus();
    words.current?.scrollIntoView({ block: "center" });
    setEditing(false);
  }, [editing, source]);

  // With no marks and no genres of its own yet, the profile shows an example (made-up games and radar) and says so.
  const sample = !rows.length && !Object.keys(saved.genres ?? {}).length;
  const shown: Row[] = sample ? SAMPLE_GAMES.map((game, index) => ({ id: -1 - index, rating: index === 2 || index === 5 ? -1 : 1, name: game.name, icon: game.cover })) : rows;
  const liked = shown.filter(row => row.rating === 1), disliked = shown.filter(row => row.rating === -1);
  const art = featureArt("perfil-gustos");
  const names = loadTasteNames();
  const played = scan.games.filter(game => (game.plays ?? 0) > 0).sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0));
  const steam = mostPlayed();
  const sideNames = { 1: "liked", [-1]: "disliked" } as Record<number, "liked" | "disliked">;

  const orbitSide = (games: Row[], title: "tasteLikedCount" | "tasteDislikedCount") => ({
    games: games.map((row): OrbitGame => ({ id: row.id, name: row.name, image: row.icon })),
    title: t(title, { n: games.length }),
    more: games.length > ORBIT_PLACES ? t("tasteMore", { n: games.length - ORBIT_PLACES }) : "",
  });
  const traitsOf = (row: Row) => row.game ? gameTraits(row.game) : loadTraits()[row.id] ?? [];
  const compared = selected ? affinityOfTraits(traitsOf(selected)) : null;
  const remove = (row: Row) => { setRemoved([...removed, { id: row.id, rating: row.rating }]); removeRating(row.id); };
  const undo = () => {
    const last = removed[removed.length - 1];
    setRemoved(removed.slice(0, -1));
    restoreRating(last.id, last.rating);
  };
  const save = () => { saveAiProfile({ ...loadAiProfile(), positive: draft.positive, negative: draft.negative }); setSaved(draft); };

  const icon = (row: Row) => row.icon ? <img className="ga-taste-icon" src={row.icon} alt="" loading="lazy" draggable={false} /> : <span className="ga-taste-icon" aria-hidden="true" />;

  return <div className="ga-taste">
    <PageHead art={art && <img src={art} alt="" />} title={t("tasteTitle")}
      actions={<GaButton onClick={() => { setSource(3); setEditing(true); }}><Pencil size={16} aria-hidden="true" /> {t("tasteEditTexts")}</GaButton>} />
    <GaTasteOrbit
      liked={orbitSide(liked, "tasteLikedCount")} disliked={orbitSide(disliked, "tasteDislikedCount")}
      center={<TasteAffinity sampleProfile={sample} />}
      label={name => t("tasteSeeCompare", { name })}
      onOpen={id => sample ? undefined : select(rows.find(row => row.id === id) ?? null)} onMore={() => setSource(0)} onHover={hover}
      caption={hovered ? t("tasteSeeCompare", { name: hovered }) : <><b>{t("tasteCaptionYou")}</b> · {t("tasteBalance")}</>} />
    {sample ? <p className="ga-hint ga-sample-note">{t("tasteSampleNote")} <b>{t("smartSampleTag")}</b></p> : null}
    <h2 className="ga-heading">{t("tasteSources")}</h2>
    <GaSourceTabs open={source} onToggle={index => setSource(source === index ? -1 : index)} tabs={[
      { title: t("tasteSrcMarks"), detail: t("tasteSrcMarksSub", { n: rows.length }) },
      { title: t("tasteSrcLibrary"), detail: t("tasteSrcLibrarySub") },
      { title: t("tasteSrcHistory"), detail: t("tasteSrcHistorySub") },
      { title: t("tasteSrcTexts"), detail: t("tasteSrcTextsSub") },
    ]} />

    {source === 0 && <section className="ga-taste-panel">
      {removed.length > 0 && <div className="ga-actions"><GaButton onClick={undo}>{t("tasteUndo")}</GaButton></div>}
      <div className="ga-taste-columns">{([1, -1] as const).map(value => <div key={value} className="ga-taste-column" data-side={sideNames[value]}>
        <h3 className="ga-heading">{t(value === 1 ? "tasteLikes" : "tasteDislikes")}</h3>
        <ul className="ga-taste-list">{rows.filter(row => row.rating === value).map(row => <li key={row.id}>
          {icon(row)}<span className="ga-taste-name">{row.name}</span>
          <GaButton onClick={() => select(row)}>{t("tasteSeeSheet")}</GaButton>
          <GaButton onClick={() => remove(row)}>{t("tasteRemoveMark")}</GaButton>
        </li>)}</ul>
      </div>)}</div>
    </section>}

    {source === 1 && <section className="ga-taste-panel">
      <ul className="ga-taste-list">{scan.games.map((game, index) => <li key={game.folder || index}>
        <span className="ga-taste-name">{game.name}</span><span className="ga-hint">{t(game.installed ? "tasteInstalled" : "tasteMissing")}</span>
      </li>)}</ul>
    </section>}

    {source === 2 && <section className="ga-taste-panel">
      {played.length || steam.length ? <ul className="ga-taste-list">
        {played.map(game => <li key={"ga-" + (game.folder || game.name)}>
          <span className="ga-taste-name">Game Access · {game.name}</span><span className="ga-hint">{t("tastePlays", { n: game.plays ?? 0 })} {ago(game.last_played, locale) ?? ""}</span>
        </li>)}
        {steam.map(game => <li key={"steam-" + game.app_id}>
          <span className="ga-taste-name">Steam · {names[game.app_id] || scan.games.find(row => row.app_id === game.app_id)?.name || game.app_id}</span><span className="ga-hint">{Math.round(game.hours)} h</span>
        </li>)}
      </ul> : <p className="ga-hint">{t("tasteActivityEmpty")}</p>}
    </section>}

    {source === 3 && <section className="ga-taste-panel">
      <div className="ga-taste-columns">{(["positive", "negative"] as const).map(field => <label key={field} className="ga-taste-column ga-path-control" data-side={field === "positive" ? "liked" : "disliked"}>
        <span className="ga-label">{t(field === "positive" ? "tasteLikes" : "tasteDislikes")}</span>
        <textarea ref={field === "positive" ? words : undefined} maxLength={PROFILE_TEXT_LIMIT} value={draft[field]}
          placeholder={t(field === "positive" ? "aiProfilePositiveHint" : "aiProfileNegativeHint")} onChange={event => setDraft({ ...draft, [field]: event.target.value })} />
        <span className="ga-hint ga-taste-count">{draft[field].length} / {PROFILE_TEXT_LIMIT}</span>
      </label>)}</div>
      <div className="ga-taste-foot">
        <span className="ga-hint" role="status">{dirty ? t("tasteUnsaved") : t("tasteSaved")}</span>
        <GaButton onClick={() => setDraft(saved)} disabled={!dirty}>{t("tasteCancel")}</GaButton>
        <GaButton variant="primary" onClick={save} disabled={!dirty}>{t("tasteSave")}</GaButton>
      </div>
    </section>}

    {selected && <GaArticle size="narrow" title={selected.name} onClose={() => select(null)}>
      <div className="ga-taste-compare">
        {compared ? <>
          <TasteAffinity traits={traitsOf(selected)} />
          <p className="ga-hint">{t("tasteCompareLegend")}</p>
          <p className="ga-label">{AXES.filter((_, index) => compared.gameValues[index] > .12).map(axis => t(axis.label)).join(" · ")}</p>
        </> : <p className="ga-hint">{t("tasteNoData")}</p>}
      </div>
    </GaArticle>}
  </div>;
}
