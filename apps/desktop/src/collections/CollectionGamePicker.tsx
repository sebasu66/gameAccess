import { GaSearchField } from "../components/ga/SearchField";
import { useEffect, useMemo, useState } from "react";
import { Check, LayoutGrid } from "lucide-react";
import { GaButton } from "../components/ga/Buttons";
import GaFloat from "../components/ga/FloatPanel";
import { queryCatalogCache } from "../catalogCache";
import { GaSwitch } from "../components/ga/Switch";
import SteamCover from "../SteamCover";
import { useI18n } from "../i18n";
import { genreConceptIds, genreLabel, offeredGenres } from "../libraryGenres";
import type { CatalogGame } from "../types";
import { gameKey, setCollectionMissing, useCollections } from "./collections";

/**
 * Elegir los juegos de una colección como una grilla. **Solo se ofrecen los que se pueden jugar** (instalados o
 * enlazados a la biblioteca): `games` es esa lista, la misma que dibuja la página. Arriba, los géneros de esa lista:
 * tocar uno pone (o saca) todos sus juegos de una vez; abajo, cada juego se toca, con un buscador por nombre. El
 * layout fija un mínimo y un máximo: pasado el máximo no se puede poner otro (Seba, 2026-12-05).
 *
 * Con «mostrar los que no tenés» (Seba, 2026-12-08) el buscador trae además juegos del catálogo.
 */
function PickerBody({ collectionId, games: own, selected, onChange, min, max, single = false, onPicked }: {
  collectionId: string; games: readonly CatalogGame[]; selected: readonly number[]; onChange: (next: number[]) => void; min: number; max: number;
  /** Uno solo, para una pieza: tocar un juego lo pone en lugar del que estaba. */
  single?: boolean;
  /** Elegir uno solo cierra la ventana. */
  onPicked?: () => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const chosen = useMemo(() => new Set(selected), [selected]);
  const missing = useCollections().find(item => item.id === collectionId)?.missing === true;
  // Lo que se va encontrando en el catálogo queda a mano: un juego elegido sigue visible al borrar la búsqueda.
  const [found, setFound] = useState<readonly CatalogGame[]>([]);
  useEffect(() => {
    const needle = query.trim();
    if (!missing || needle.length < 2) return;
    let alive = true;
    const wait = window.setTimeout(() => {
      void queryCatalogCache({ query: needle, limit: 24, sort_by: "steam-popularity", sort_direction: "desc" })
        .then(result => { if (alive) setFound(was => [...was, ...result.items.filter(game => game.app_id && !was.some(old => old.app_id === game.app_id))]); })
        .catch(() => { /* quedan los propios */ });
    }, 250);
    return () => { alive = false; window.clearTimeout(wait); };
  }, [missing, query]);
  const games = useMemo(() => {
    if (!missing) return own;
    const have = new Set(own.map(gameKey));
    const needle = query.trim();
    return [...own, ...found.filter(game => !have.has(gameKey(game)) && (needle || chosen.has(gameKey(game))))];
  }, [missing, own, found, query, chosen]);
  const byGenre = useMemo(() => {
    const map = new Map<string, CatalogGame[]>();
    for (const game of games) for (const id of new Set(genreConceptIds(game.genres))) map.set(id, [...(map.get(id) ?? []), game]);
    return map;
  }, [games]);
  const genres = useMemo(() => offeredGenres(games.flatMap(game => game.genres ?? [])).filter(id => byGenre.has(id)), [games, byGenre]);
  // Los géneros tocados son un filtro de la grilla (cualquiera de ellos); sin ninguno, se ven todos los juegos.
  const [only, setOnly] = useState<readonly string[]>([]);
  const shown = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return games.filter(game => (!only.length || genreConceptIds(game.genres).some(id => only.includes(id)))
      && (!needle || game.name.toLocaleLowerCase().includes(needle)));
  }, [games, query, only]);
  const count = selected.length;
  const full = !single && count >= max;

  const toggleGame = (game: CatalogGame) => {
    const key = gameKey(game);
    if (single) { onChange([key]); onPicked?.(); }
    else if (chosen.has(key)) onChange(selected.filter(each => each !== key));
    else if (!full) onChange([...selected, key]);
  };
  const toggleFilter = (id: string) => setOnly(was => was.includes(id) ? was.filter(each => each !== id) : [...was, id]);
  // Poner o sacar de una vez todos los que se ven: si ya están todos, los saca; si no, los pone hasta el máximo.
  const shownKeys = shown.map(gameKey);
  const allShown = shownKeys.length > 0 && shownKeys.every(key => chosen.has(key));
  const toggleShown = () => onChange(allShown ? selected.filter(key => !shownKeys.includes(key)) : [...new Set([...selected, ...shownKeys])].slice(0, max));

  return <div className="ga-col-pick ga-col-pick-big">
    <GaSwitch label={t("colMissing")} checked={missing} onChange={on => setCollectionMissing(collectionId, on)} />
    {missing ? <p className="ga-hint">{t("colMissingHint")}</p> : null}
    {single ? null : <div className="ga-col-edit-group">
      <span className="ga-col-edit-head">{t("colPickGenres")}</span>
      <div className="ga-col-edit-choices">
        {genres.map(id => {
          const keys = (byGenre.get(id) ?? []).map(gameKey), count = keys.filter(key => chosen.has(key)).length;
          return <button key={id} type="button" className="ga-col-edit-choice" aria-pressed={only.includes(id)} onClick={() => toggleFilter(id)}>
            {genreLabel(id)} <small>{count}/{keys.length}</small>
          </button>;
        })}
      </div>
    </div>}
    <div className="ga-col-edit-field">
      <span>{single ? t("colPieceGame") : t("colPickGames", { n: count })}</span>
      <GaSearchField compact value={query} onChange={setQuery} hint={t("colPickSearch")} />
    </div>
    {single ? null : <>
      <div className="ga-col-edit-choices">
        <button type="button" className="ga-col-edit-choice" disabled={!shown.length} onClick={toggleShown}>{t(allShown ? "colPickNone" : "colPickAll", { n: shown.length })}</button>
      </div>
      <p className={count < min || full ? "ga-status is-warn" : "ga-hint"} role="status">{t("colPickLimit", { n: count, min, max })}</p>
    </>}
    {!shown.length ? <p className="ga-hint">{t("colPickEmpty")}</p> : null}
    <ul className="ga-col-pick-grid">
      {shown.map(game => <li key={game.id}>
        <button type="button" className="ga-col-pick-game" aria-pressed={chosen.has(gameKey(game))} disabled={full && !chosen.has(gameKey(game))} title={game.name} aria-label={game.name} onClick={() => toggleGame(game)}>
          <span className="ga-col-pick-cover"><SteamCover game={game} /></span>
          {chosen.has(gameKey(game)) ? <Check className="ga-col-pick-mark" aria-hidden="true" /> : null}
        </button>
      </li>)}
    </ul>
  </div>;
}

/**
 * El selector de juegos como **una ventana amplia aparte** (Seba, 2026-12-17): en el inspector, angosto, queda un botón
 * con lo elegido; la grilla con géneros y buscador se abre en su propio panel flotante, ancho y alto.
 */
export default function CollectionGamePicker(props: Parameters<typeof PickerBody>[0]) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const { single, selected, games } = props;
  const name = single ? games.find(game => gameKey(game) === selected[0])?.name : undefined;
  return <>
    <GaButton icon={<LayoutGrid size={14} aria-hidden="true" />} onClick={() => setOpen(true)}>
      {single ? (name ?? t("colPickChoose")) : t("colPickOpen", { n: selected.length })}
    </GaButton>
    {open ? <GaFloat id="col-pick" className="ga-col-pick-float" title={single ? t("colPieceGame") : t("colPropGames")} onClose={() => setOpen(false)}
      foot={<GaButton variant="primary" onClick={() => setOpen(false)}>{t("editDone")}</GaButton>}>
      <PickerBody {...props} onPicked={() => setOpen(false)} />
    </GaFloat> : null}
  </>;
}
