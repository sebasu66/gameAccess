import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ImagePlus, LayoutTemplate, Wallpaper } from "lucide-react";
import { GaButton, GaIconButton } from "../../components/ga/Buttons";
import { artLook, useSlantArt } from "../../components/ga/slantArt";
import { gameCardKey, useGameCards } from "../../gameCard";
import { useOwnPictures } from "../../gameImages";
import { useI18n } from "../../i18n";
import { useHiveSound } from "../../library-hive/hive";
import { jukeGameTick, jukeGenreClunk, setHiveSoundOn } from "../../library-hive/hiveSound";
import { genreLabel, primaryGenre } from "../../libraryGenres";
import type { CatalogGame } from "../../types";
import CollectionGear from "../CollectionGear";
import { gameKey, openCollectionStudio, useCollectionEditor, type Collection } from "../collections";
import JukeboxAmbience from "./JukeboxAmbience";
import JukeboxArtEditor from "./JukeboxArtEditor";
import JukeboxBackdrop from "./JukeboxBackdrop";
import JukeboxCutout from "./JukeboxCutout";
import JukeboxFlag from "./JukeboxFlag";
import { VIDEO_OPTIONS, type VideoOptions } from "./JukeboxVideoBar";
import JukeboxDials, { dialWheel, GAME, sizesOf } from "./JukeboxDials";
import JukeboxSheet from "./JukeboxSheet";
import { useJukeboxEffect } from "./jukeboxEffects";
import { cornerOf, dialOf, heroOf } from "./jukeboxHeroes";
import { usePreloadBackdrops } from "./jukeboxLoad";
import { dialOffsets, wrap } from "./jukeboxMath";
import { useGenreFocus } from "./useGenreFocus";
import { useJukeboxOpening } from "./useJukeboxOpening";
import "./collection-jukebox.css";

/**
 * La distribución **«rocola»** de una colección (maquetas de Seba, 2026-12-10): dos diales con el centro en la esquina
 * de abajo a la izquierda, de los que se ve un cuarto. El de adentro elige el género; el de afuera recorre los juegos de
 * ese género y el elegido se eleva sobre los demás. En la esquina opuesta, su ficha. El fondo grande es del juego
 * elegido; el género se ve en el color de todo, en su nombre y en el arte del círculo de la
 * esquina de abajo, que crece cuando no se está eligiendo género y deja asomar a su personaje.
 */
const OTHER = "other";
/** El tamaño del círculo de la esquina con el dial achicado. El mismo que usa el CSS para achicar el dial de juegos. */
const FOLDED_HUB = 29;
/** Hasta dónde crece todo: una centésima del alto no pasa de estos píxeles, aunque la pantalla sea más grande. */
const MAX_UNIT = 12.3;
/** Desde qué proporción (ancho sobre alto) de la vista se arma la disposición ultrawide: 21:9 da cerca de 2,5. */
const WIDE_FROM = 2.3;
/** Los géneros que comparten arte con otro. */
const SAME_ART: Record<string, string> = {
  turn_based_strategy: "strategy", real_time_strategy: "strategy", tactical: "strategy", card_and_board: "strategy",
  hack_and_slash: "action", fighting: "action", roguelike: "action", survival: "horror", mystery: "horror",
  sandbox: "simulation", fantasy: "rpg", massively_multiplayer: "rpg", open_world: "adventure",
  platformer: "adventure", metroidvania: "adventure", point_and_click: "puzzle", visual_novel: "puzzle",
};
/** Qué arte le toca a un género: el suyo, el que comparte con otro, o el genérico. */
const artOf = (genre: string) => { const art = SAME_ART[genre] ?? genre; return heroOf(art) ? art : "other"; };

export default function CollectionJukebox({ collection, games }: { collection: Collection; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const cards = useGameCards();
  const [effect] = useJukeboxEffect();
  const arts = useSlantArt();
  // Cambiar la imagen de un género o el fondo de un juego es parte de editar la pantalla: solo con el lápiz puesto.
  const editing = useCollectionEditor() === collection.id;
  const [open, setOpen] = useState<"genre" | "back" | null>(null);
  const editingArt = editing && open === "genre";
  const editingBack = editing && open === "back";
  useEffect(() => { if (!editing) setOpen(null); }, [editing]);
  // Cada dial suena distinto, y los dos se apagan con el ajuste de sonido de la colmena.
  const sound = useHiveSound();
  useEffect(() => { setHiveSoundOn(sound); }, [sound]);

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
  // Los fondos de toda la colección, por detrás: primero los del género que se está mirando.
  // En fila (useJukeboxOpening): primero la página, después los diales, después la imagen del fondo y al final, por detrás, las demás.
  const stage = useRef<HTMLDivElement>(null);
  const opening = useJukeboxOpening(stage, Boolean(game));
  usePreloadBackdrops(useMemo(() => group && opening.calm ? [...group.games, ...groups.filter(item => item !== group).flatMap(item => item.games)] : [], [group, groups, opening.calm]));
  const nameOf = (id: string) => id === OTHER ? t("colJukeOther") : genreLabel(id);
  const { focus, use, hover, leave, release } = useGenreFocus();
  const [video, setVideo] = useState<VideoOptions>(VIDEO_OPTIONS);
  const changeVideo = (change: Partial<VideoOptions>) => setVideo(was => ({ ...was, ...change }));
  const [playing, setPlaying] = useState(false);
  const spinGames = (by: number) => {
    release();
    if (!group || !by) return;
    jukeGameTick(turn + by);
    setTurns(was => ({ ...was, [group.id]: (was[group.id] ?? 0) + by }));
  };
  const spinGenres = (by: number) => {
    use();
    if (by) jukeGenreClunk(genreTurn + by);
    setGenreTurn(was => was + by);
  };
  const keys = (event: KeyboardEvent) => {
    const moves: Record<string, () => void> = { ArrowRight: () => spinGames(1), ArrowLeft: () => spinGames(-1), ArrowDown: () => spinGenres(1), ArrowUp: () => spinGenres(-1) };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    event.stopPropagation();
    move();
  };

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
  const u = Math.min(MAX_UNIT, size.height / 100, size.width * 9 / 1600);
  // Al entrar, las flechas ya mueven los diales sin tener que tocar nada.
  useEffect(() => { stage.current?.focus({ preventScroll: true }); }, [games.length === 0]);

  // Las imágenes que puso el jugador (las de esta colección o las de la ficha) de los juegos que están a la vista.
  const ownOf = (item: CatalogGame) => collection.covers?.[String(gameKey(item))] ?? cards[gameCardKey(item)]?.cover;
  const pictures = useOwnPictures(group ? dialOffsets(group.games.length, GAME.reach, true).map(offset => ownOf(group.games[wrap(turn + offset, group.games.length)])) : []);

  const pictureOf = (item: CatalogGame) => { const source = ownOf(item); return source ? pictures.get(source) || undefined : undefined; };
  const backKey = (item: CatalogGame) => `jukeback:${gameKey(item)}`;

  if (!games.length || !group || !game) return <div className="ga-race-empty ga-stack">
    <p>{t("colRaceEmpty")}</p>
    <div className="ga-actions"><GaButton variant="primary" icon={<LayoutTemplate size={18} aria-hidden="true" />} onClick={() => openCollectionStudio(collection.id, "games")}>{t("colGearGames")}</GaButton></div>
  </div>;

  const art = artOf(group.id);
  // La imagen que el jugador le puso a este género, y cómo la acomodó, mandan sobre la de la aplicación.
  const artKey = `juke:${group.id}`;
  const edit = arts[artKey];
  // El dial ilustrado es solo del género exacto: uno prestado diría otro nombre.
  const dial = edit?.src ? undefined : dialOf(group.id);
  const hero = edit?.src ?? dial ?? heroOf(art);
  const colours = dialOf(group.id) ? group.id : SAME_ART[group.id] ?? group.id;
  // Si la colección tiene diales ilustrados, la esquina mide siempre lo mismo (también en los géneros que aún no tienen),
  // para que no salte al pasar de uno a otro.
  const steady = groups.some(item => dialOf(item.id));
  const corner = cornerOf(group.id);
  const fit = edit ? { transform: `translate(${edit.dx}%, ${edit.dy}%) scale(${edit.zoom}) rotate(${edit.rotate ?? 0}deg)`, ...artLook(edit) } : undefined;
  // Mientras se edita, la esquina queda grande para verla.
  const shownFocus = editingArt ? "games" : focus;
  // Con el puntero lejos se esconde el selector de géneros y se achica todo el dial: el de juegos sigue andando, en
  // menos lugar, y la imagen de la esquina no crece (Seba, 2026-12-10).
  // En una pantalla ultrawide sobra lugar: el dial no se achica y las miniaturas pasan a una columna a la derecha.
  const wide = size.height > 0 && size.width / size.height > WIDE_FROM;
  const fold = wide || shownFocus === "genres" ? "open" : "folded";
  const sizes = sizesOf(shownFocus, steady);
  const hub = fold === "open" || editingArt ? sizes.hub : FOLDED_HUB;

  return <div ref={stage} className="ga-juke ga-full-view" data-genre={colours} data-dial-art={dial ? true : undefined} data-focus={shownFocus} data-fold={fold} data-wide={wide || undefined} data-video={playing || video.show || undefined} data-effect={effect} data-entered={opening.entered || undefined} data-drawn={opening.revealed || undefined} tabIndex={0} role="region" aria-label={t("colJukeLabel")} onKeyDown={keys} onWheel={dialWheel(fold === "open" ? sizes.genre.to : hub, spinGenres, spinGames)} style={{ "--ga-juke-u": `${u}px`, "--ga-juke-hub": hub } as CSSProperties}>
    <JukeboxBackdrop game={game} pictureOf={pictureOf} editOf={item => arts[backKey(item)]} effect={effect} hold={!opening.revealed}
      onOpened={opening.calm ? undefined : opening.backdropDone} />
    <div className="ga-juke-shade" />
    {/* El paisaje del género, en la esquina opuesta al dial: enmarca a todos sus juegos. */}
    {corner ? <div key={corner} className="ga-juke-corner" aria-hidden="true"><span><img src={corner} alt="" draggable={false} /></span></div> : null}
    {/* La imagen del género otra vez, enorme y borrosa, detrás del dial de juegos: es su fondo donde no hay cartas. */}
    <div className="ga-juke-halo" data-art={hero ? art : undefined} aria-hidden="true">
      {hero ? <img key={hero} src={hero} alt="" draggable={false} /> : null}
    </div>
    <JukeboxDials focus={shownFocus} steady={steady} onGenreHover={hover} onGenreLeave={leave} genres={groups.map(item => ({ id: item.id, name: nameOf(item.id) }))} genreTurn={genreTurn} onGenre={spinGenres}
      games={group.games} gameTurn={turn} onGame={spinGames} pictureOf={pictureOf} />

    <div className="ga-juke-hub" data-art={hero ? art : undefined} aria-hidden="true">
      {hero && !dial ? <JukeboxAmbience key={art} art={art} /> : null}
      {hero ? <img key={hero} src={hero} alt="" draggable={false} style={fit} /> : null}
    </div>
    {dial ? null : <JukeboxCutout art={art} own={edit?.src} fit={fit} />}
    {editing ? <div className="ga-juke-edit">
      <GaIconButton className="ga-col-gear" tip icon={<ImagePlus size={16} aria-hidden="true" />} label={t("colJukeArtEdit")} pressed={editingArt} onClick={() => setOpen(was => was === "genre" ? null : "genre")} />
      <GaIconButton className="ga-col-gear" tip icon={<Wallpaper size={16} aria-hidden="true" />} label={t("colJukeBackEdit")} pressed={editingBack} onClick={() => setOpen(was => was === "back" ? null : "back")} />
    </div> : null}
    {editingArt ? <JukeboxArtEditor artKey={artKey} panel="rocola-imagen" title={t("colJukeArtTitle", { genre: nameOf(group.id) })} hint={t("colJukeArtHint")} dragClassName="ga-juke-art-drag" maxWidth={900} edit={edit} onClose={() => setOpen(null)} /> : null}
    {editingBack ? <JukeboxArtEditor key={`back ${game.id}`} artKey={backKey(game)} panel="rocola-fondo" title={t("colJukeBackTitle", { game: game.name })} hint={t("colJukeBackHint")} dragClassName="ga-juke-back-drag" maxWidth={1600} game={game.app_id ? { appId: game.app_id, name: game.name } : undefined} edit={arts[backKey(game)]} onClose={() => setOpen(null)} /> : null}
    <b className="ga-juke-genre-tag" data-dial={dial ? true : undefined} style={{ "--ga-juke-tag-chars": nameOf(group.id).length } as CSSProperties}>{nameOf(group.id)}</b>

    <JukeboxFlag games={group.games} onHover={hover} onLeave={leave} onOpen={use} />

    <JukeboxSheet key={game.id} game={game} genre={nameOf(group.id)} options={video} onOptions={changeVideo} onStep={spinGames} onGenre={spinGenres} onPlaying={setPlaying}
      nextName={group.games.length > 1 ? group.games[wrap(turn + 1, group.games.length)].name : undefined} />
    <CollectionGear collection={collection} part="games" className="ga-col-gear-corner" />
  </div>;
}
