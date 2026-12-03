import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import SteamCover from "../SteamCover";
import { useI18n } from "../i18n";
import { genreConceptIds, genreLabel, offeredGenres } from "../libraryGenres";
import type { CatalogGame } from "../types";
import { gameKey, setCollectionGames, type Collection } from "./collections";

/**
 * Elegir los juegos de una colección **adentro del diálogo**, como una grilla (Seba, 2026-12-02): ya no se toca la grilla
 * que queda detrás. Arriba, los géneros de lo que hay instalado: tocar uno pone (o saca) todos sus juegos de una vez; abajo,
 * cada juego se toca para ponerlo o sacarlo, con un buscador por nombre. Lo que se toca se ve al instante; «Guardar» y
 * «Cancelar» son del diálogo (CollectionEditor.tsx).
 */
export default function CollectionGamePicker({ collection, games }: { collection: Collection; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const chosen = useMemo(() => new Set(collection.games), [collection.games]);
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

  const toggleGame = (game: CatalogGame) => setCollectionGames(collection.id, chosen.has(gameKey(game)) ? collection.games.filter(key => key !== gameKey(game)) : [...collection.games, gameKey(game)]);
  const toggleFilter = (id: string) => setOnly(was => was.includes(id) ? was.filter(each => each !== id) : [...was, id]);
  // Poner o sacar de una vez todos los que se ven: si ya están todos, los saca.
  const shownKeys = shown.map(gameKey);
  const allShown = shownKeys.length > 0 && shownKeys.every(key => chosen.has(key));
  const toggleShown = () => setCollectionGames(collection.id, allShown ? collection.games.filter(key => !shownKeys.includes(key)) : [...new Set([...collection.games, ...shownKeys])]);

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
      <span>{t("colPickGames", { n: collection.games.length })}</span>
      <input type="search" value={query} placeholder={t("colPickSearch")} onChange={event => setQuery(event.target.value)} />
    </label>
    <div className="ga-col-edit-choices">
      <button type="button" className="ga-col-edit-choice" disabled={!shown.length} onClick={toggleShown}>{t(allShown ? "colPickNone" : "colPickAll", { n: shown.length })}</button>
    </div>
    {!shown.length ? <p className="ga-hint">{t("colPickEmpty")}</p> : null}
    <ul className="ga-col-pick-grid">
      {shown.map(game => <li key={game.id}>
        <button type="button" className="ga-col-pick-game" aria-pressed={chosen.has(gameKey(game))} title={game.name} aria-label={game.name} onClick={() => toggleGame(game)}>
          <span className="ga-col-pick-cover"><SteamCover game={game} /></span>
          {chosen.has(gameKey(game)) ? <Check className="ga-col-pick-mark" aria-hidden="true" /> : null}
        </button>
      </li>)}
    </ul>
  </div>;
}
