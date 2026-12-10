import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { LayoutTemplate } from "lucide-react";
import { GaButton } from "../../components/ga/Buttons";
import { gameCardKey, useGameCards } from "../../gameCard";
import { useOwnPictures } from "../../gameImages";
import { useI18n } from "../../i18n";
import { genreLabel, primaryGenre } from "../../libraryGenres";
import type { CatalogGame } from "../../types";
import CollectionGear from "../CollectionGear";
import { gameKey, openCollectionStudio, type Collection } from "../collections";
import JukeboxBackdrop from "./JukeboxBackdrop";
import JukeboxCutout from "./JukeboxCutout";
import JukeboxDials, { SIZES } from "./JukeboxDials";
import JukeboxSheet from "./JukeboxSheet";
import { dialOffsets, wrap } from "./jukeboxMath";
import { useGenreFocus } from "./useGenreFocus";
import "./collection-jukebox.css";

/**
 * La distribución **«rocola»** de una colección (maquetas de Seba, 2026-12-10): dos diales con el centro en la esquina
 * de abajo a la izquierda, de los que se ve un cuarto. El de adentro elige el género; el de afuera recorre los juegos de
 * ese género y el elegido se eleva sobre los demás. En la esquina opuesta, su ficha. El fondo grande es del juego
 * elegido; el género se ve en el color de todo, en su nombre y en el arte del círculo de la
 * esquina de abajo, que crece cuando no se está eligiendo género y deja asomar a su personaje.
 */
const OTHER = "other";
const backgrounds = import.meta.glob<string>("../../assets/rocola/fondo-*.webp", { eager: true, query: "?url", import: "default" });
/** Los géneros que comparten arte con otro. */
const SAME_ART: Record<string, string> = {
  turn_based_strategy: "strategy", real_time_strategy: "strategy", tactical: "strategy", card_and_board: "strategy",
  hack_and_slash: "action", fighting: "action", roguelike: "action", survival: "horror", mystery: "horror",
  sci_fi: "simulation", sandbox: "simulation", fantasy: "rpg", massively_multiplayer: "rpg", open_world: "adventure",
  platformer: "adventure", metroidvania: "adventure", point_and_click: "puzzle", visual_novel: "puzzle",
};
const sceneOf = (art: string) => backgrounds[`../../assets/rocola/fondo-${art}.webp`];
/** Qué arte le toca a un género: el suyo, el que comparte con otro, o el genérico. */
const artOf = (genre: string) => { const art = SAME_ART[genre] ?? genre; return sceneOf(art) ? art : "other"; };

export default function CollectionJukebox({ collection, games }: { collection: Collection; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const cards = useGameCards();

  // Un grupo por género, los más grandes primero; lo que no tiene género va junto al final.
  const groups = useMemo(() => {
    const found = new Map<string, CatalogGame[]>();
    for (const game of games) {
      const id = cards[gameCardKey(game)]?.genre ?? primaryGenre(game) ?? OTHER;
      found.set(id, [...found.get(id) ?? [], game]);
    }
    return [...found].map(([id, list]) => ({ id, games: list }))
      .sort((a, b) => Number(a.id === OTHER) - Number(b.id === OTHER) || b.games.length - a.games.length);
  }, [games, cards]);

  const [genreTurn, setGenreTurn] = useState(0);
  const [turns, setTurns] = useState<Record<string, number>>({});
  const group = groups.length ? groups[wrap(genreTurn, groups.length)] : undefined;
  const turn = group ? turns[group.id] ?? 0 : 0;
  const game = group?.games[wrap(turn, group.games.length)];
  const nameOf = (id: string) => id === OTHER ? t("colJukeOther") : genreLabel(id);
  const { focus, use, hover, leave, release } = useGenreFocus();
  const spinGames = (by: number) => {
    release();
    if (group && by) setTurns(was => ({ ...was, [group.id]: (was[group.id] ?? 0) + by }));
  };
  const spinGenres = (by: number) => { use(); setGenreTurn(was => was + by); };
  const keys = (event: KeyboardEvent) => {
    const moves: Record<string, () => void> = { ArrowRight: () => spinGames(1), ArrowLeft: () => spinGames(-1), ArrowDown: () => spinGenres(1), ArrowUp: () => spinGenres(-1) };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    event.stopPropagation();
    move();
  };

  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [games.length === 0]);
  const u = Math.min(size.height, size.width * 9 / 16) / 100;
  // Al entrar, las flechas ya mueven los diales sin tener que tocar nada.
  useEffect(() => { stage.current?.focus({ preventScroll: true }); }, [games.length === 0]);

  // Las imágenes que puso el jugador (las de esta colección o las de la ficha) de los juegos que están a la vista.
  const ownOf = (item: CatalogGame) => collection.covers?.[String(gameKey(item))] ?? cards[gameCardKey(item)]?.cover;
  const pictures = useOwnPictures(group ? dialOffsets(group.games.length, 3).map(offset => ownOf(group.games[wrap(turn + offset, group.games.length)])) : []);

  const pictureOf = (item: CatalogGame) => { const source = ownOf(item); return source ? pictures.get(source) || undefined : undefined; };

  if (!games.length || !group || !game) return <div className="ga-race-empty ga-stack">
    <p>{t("colRaceEmpty")}</p>
    <div className="ga-actions"><GaButton variant="primary" icon={<LayoutTemplate size={18} aria-hidden="true" />} onClick={() => openCollectionStudio(collection.id, "games")}>{t("colGearGames")}</GaButton></div>
  </div>;

  const art = artOf(group.id);
  const scene = sceneOf(art);

  return <div ref={stage} className="ga-juke" data-genre={SAME_ART[group.id] ?? group.id} data-focus={focus} tabIndex={0} role="region" aria-label={t("colJukeLabel")} onKeyDown={keys} style={{ "--ga-juke-u": `${u}px`, "--ga-juke-hub": SIZES[focus].hub } as CSSProperties}>
    <JukeboxBackdrop game={game} pictureOf={pictureOf} />
    <div className="ga-juke-shade" />
    <JukeboxDials focus={focus} onGenreHover={hover} onGenreLeave={leave} genres={groups.map(item => ({ id: item.id, name: nameOf(item.id) }))} genreTurn={genreTurn} onGenre={spinGenres}
      games={group.games} gameTurn={turn} onGame={spinGames} pictureOf={pictureOf} />

    <div className="ga-juke-hub" aria-hidden="true">{scene ? <img key={scene} src={scene} alt="" draggable={false} /> : null}</div>
    <JukeboxCutout art={art} />
    <b className="ga-juke-genre-tag">{nameOf(group.id)}</b>

    <JukeboxSheet key={game.id} game={game} genre={nameOf(group.id)} />
    <CollectionGear collection={collection} part="games" className="ga-col-gear-corner" />
  </div>;
}
