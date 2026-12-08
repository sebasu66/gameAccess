import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import SteamCover from "../SteamCover";
import { useI18n } from "../i18n";
import { genreConceptIds, genreLabel, offeredGenres } from "../libraryGenres";
import type { CatalogGame } from "../types";
import { gameKey } from "./collections";

/**
 * Elegir los juegos de una colección como una grilla. **Solo se ofrecen los que se pueden jugar** (instalados o
 * enlazados a la biblioteca): `games` es esa lista, la misma que dibuja la página. Arriba, los géneros de esa lista:
 * tocar uno pone (o saca) todos sus juegos de una vez; abajo, cada juego se toca, con un buscador por nombre. El
 * layout fija un mínimo y un máximo: pasado el máximo no se puede poner otro (Seba, 2026-12-05).
 */
export default function CollectionGamePicker({ games, selected, onChange, min, max }: {
  games: readonly CatalogGame[]; selected: readonly number[]; onChange: (next: number[]) => void; min: number; max: number;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const chosen = useMemo(() => new Set(selected), [selected]);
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
  const full = count >= max;

  const toggleGame = (game: CatalogGame) => {
    const key = gameKey(game);
    if (chosen.has(key)) onChange(selected.filter(each => each !== key));
    else if (!full) onChange([...selected, key]);
  };
  const toggleFilter = (id: string) => setOnly(was => was.includes(id) ? was.filter(each => each !== id) : [...was, id]);
  // Poner o sacar de una vez todos los que se ven: si ya están todos, los saca; si no, los pone hasta el máximo.
  const shownKeys = shown.map(gameKey);
  const allShown = shownKeys.length > 0 && shownKeys.every(key => chosen.has(key));
  const toggleShown = () => onChange(allShown ? selected.filter(key => !shownKeys.includes(key)) : [...new Set([...selected, ...shownKeys])].slice(0, max));

  return <div className="ga-col-pick">
    <div className="ga-col-edit-group">
      <span className="ga-col-edit-head">{t("colPickGenres")}</span>
      <div className="ga-col-edit-choices">
        {genres.map(id => {
          const keys = (byGenre.get(id) ?? []).map(gameKey), count = keys.filter(key => chosen.has(key)).length;
          return <button key={id} type="button" className="ga-col-edit-choice" aria-pressed={only.includes(id)} onClick={() => toggleFilter(id)}>
            {genreLabel(id)} <small>{count}/{keys.length}</small>
          </button>;
        })}
      </div>
    </div>
    <label className="ga-col-edit-field">
      <span>{t("colPickGames", { n: count })}</span>
      <input type="search" value={query} placeholder={t("colPickSearch")} onChange={event => setQuery(event.target.value)} />
    </label>
    <div className="ga-col-edit-choices">
      <button type="button" className="ga-col-edit-choice" disabled={!shown.length} onClick={toggleShown}>{t(allShown ? "colPickNone" : "colPickAll", { n: shown.length })}</button>
    </div>
    <p className={count < min || full ? "ga-status is-warn" : "ga-hint"} role="status">{t("colPickLimit", { n: count, min, max })}</p>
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
