import { useEffect, useId, useState, type CSSProperties, type SyntheticEvent, type WheelEvent } from "react";
import { usePortraitArtwork } from "../../GameArt";
import { useI18n } from "../../i18n";
import { isPortraitArtwork } from "../../libraryArtwork";
import { genreIcon } from "../../libraryGenres";
import type { CatalogGame } from "../../types";
import { dialOffsets, sector, wrap } from "./jukeboxMath";

/**
 * Los dos diales de la rocola, dibujados en un solo plano: el centro está en la esquina de abajo a la izquierda y se ve
 * un cuarto. Adentro, el de géneros; afuera y más atrás, el de los juegos del género. Cada lugar es un gajo. Las
 * medidas son centésimas del alto de la escena (las unidades del `viewBox`).
 *
 * Se acomodan según cuál se está usando (Seba, 2026-12-10): eligiendo género, su anillo es ancho y el círculo de la
 * esquina, chico; si no, el anillo se angosta para darle lugar a la imagen de la esquina.
 */
export const DIAL = 83;
export const SIZES = {
  genres: { hub: 31.5, genre: { from: 32, to: 52 }, game: { from: 53.5, to: 75, lift: 81 }, icon: { at: 39.5, scale: 1.05 } },
  games: { hub: 38.5, genre: { from: 39, to: 49.5 }, game: { from: 50.5, to: 75, lift: 81 }, icon: { at: 44.25, scale: .78 } },
} as const;
export type DialFocus = keyof typeof SIZES;
/** Nunca más de seis géneros a la vista: gajos de 15°, con lugar para el símbolo y el nombre. */
const GENRE = { step: 15, reach: 3, first: -2 };
/** Por dónde corre el nombre de un género: un arco cerca del borde de afuera del gajo. */
const LABEL = SIZES.genres.genre.to - 5;
/** El cuarto que se ve muestra unos tres lugares a cada lado del elegido; los demás esperan fuera de la pantalla. */
export const GAME = { step: 18, reach: 6 };
/** Dónde va el puntaje sobre la moldura: justo debajo del elegido (grados desde la horizontal) y cuánto ocupa a cada lado. */
const SCORE = { at: 36, half: 7.5, radius: 77.4 };
/** La moldura pegada al borde del dial, con las rayitas adentro, que sigue abajo como el panel de «Jugar». El elegido pasa por encima. */
const MOLDING = { from: 75, to: 79 };
/** La caja de la imagen de un gajo cubre los dos tamaños: al cambiar solo se mueve el recorte. */
const ART = { from: SIZES.games.game.from, to: SIZES.games.game.lift };
/** Dónde queda el elegido: arriba y un poco a la derecha, apuntando a la ficha. */
const POINTER = 55;
/** Lo mínimo entre dos pasos de la rueda: corto, para que girar se sienta inmediato. */
const WHEEL_PAUSE = 60;

const onCircle = (radius: number, degrees: number) => `${(radius * Math.cos(degrees * Math.PI / 180)).toFixed(3)} ${(-radius * Math.sin(degrees * Math.PI / 180)).toFixed(3)}`;
/** La franja de medidas, de abajo (la horizontal) hacia arriba: se llena según el puntaje. */
const METER = (MOLDING.from + MOLDING.to) / 2;
const meterArc = `M ${METER} 0 A ${METER} ${METER} 0 0 0 0 ${-METER}`;
const scoreArc = `M ${onCircle(SCORE.radius, SCORE.at + SCORE.half)} A ${SCORE.radius} ${SCORE.radius} 0 0 1 ${onCircle(SCORE.radius, SCORE.at - SCORE.half)}`;
const steam = (appId: number, file: string) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/${file}`;
const turnTo = (offset: number, step: number) => ({ "--ga-juke-angle": `${POINTER - offset * step}deg` }) as CSSProperties;

export interface DialGenre { id: string; name: string }

let lastWheel = 0;
const wheel = (spin: (by: number) => void) => (event: WheelEvent) => {
  if (event.timeStamp - lastWheel < WHEEL_PAUSE) return;
  lastWheel = event.timeStamp;
  spin(Math.sign(event.deltaY));
};

export default function JukeboxDials({ focus, genres, genreTurn, onGenre, onGenreHover, onGenreLeave, games, gameTurn, onGame, pictureOf }: {
  focus: DialFocus;
  genres: readonly DialGenre[]; genreTurn: number; onGenre: (by: number) => void;
  /** El puntero anda sobre el dial de géneros, o lo dejó. */
  onGenreHover: () => void; onGenreLeave: () => void;
  games: readonly CatalogGame[]; gameTurn: number; onGame: (by: number) => void;
  /** La imagen que el jugador le puso a un juego, si le puso una. */
  pictureOf: (game: CatalogGame) => string | undefined;
}) {
  const { t } = useI18n();
  const id = useId().replace(/:/g, "");
  const current = genres[wrap(genreTurn, genres.length)];
  const size = SIZES[focus];
  const genreHalf = GENRE.step / 2 - .25, gameHalf = GAME.step / 2 - .3;
  const genreShape = sector(size.genre.from, size.genre.to, genreHalf);
  const gameShape = sector(size.game.from, size.game.to, gameHalf);
  const liftedShape = sector(size.game.from, size.game.lift, gameHalf);
  // La forma va como estilo (`d: path()`), que es lo que permite que el cambio de tamaño se anime.
  const shape = (path: string) => ({ d: `path("${path}")` }) as CSSProperties;
  const ring = ({ from, to }: { from: number; to: number }) => ({ r: `${(from + to) / 2}px`, strokeWidth: to - from }) as CSSProperties;
  const chosen = games[wrap(gameTurn, games.length)];
  const score = chosen?.steam_review_score ? Math.round(chosen.steam_review_score) : null;
  const labelEnd = (degrees: number) => `${(LABEL * Math.cos(degrees * Math.PI / 180)).toFixed(3)} ${(LABEL * Math.sin(degrees * Math.PI / 180)).toFixed(3)}`;
  /** Lo que mide el arco de un gajo: un nombre más largo se aprieta para entrar. */
  const room = LABEL * genreHalf * 2 * Math.PI / 180 - 1.2;

  return <svg className="ga-juke-dials" viewBox={`0 ${-DIAL} ${DIAL} ${DIAL}`}>
    <defs>
      <clipPath id={`${id}-game`}><path className="ga-juke-morph" d={gameShape} style={shape(gameShape)} /></clipPath>
      <clipPath id={`${id}-lifted`}><path className="ga-juke-morph" d={liftedShape} style={shape(liftedShape)} /></clipPath>
      <path id={`${id}-score`} d={scoreArc} />
      <path id={`${id}-label`} d={`M ${labelEnd(-genreHalf)} A ${LABEL} ${LABEL} 0 0 1 ${labelEnd(genreHalf)}`} />
    </defs>

    <g className="ga-juke-games" role="listbox" aria-label={t("colJukeGames", { genre: current.name })} onWheel={wheel(onGame)}>
      <circle className="ga-juke-track ga-juke-morph" data-dial="games" r={(size.game.from + size.game.to) / 2} style={ring(size.game)} />
      <g aria-hidden="true">
        <circle className="ga-juke-molding" r={(MOLDING.from + MOLDING.to) / 2} strokeWidth={MOLDING.to - MOLDING.from} />
        <path className="ga-juke-meter" d={meterArc} pathLength={100} strokeWidth={MOLDING.to - MOLDING.from - .6} style={{ strokeDasharray: `${score ?? 0} 100` }} />
        <circle className="ga-juke-ticks" r={MOLDING.from + .7} strokeWidth={.9} />
        <circle className="ga-juke-molding-line" r={MOLDING.to - .15} strokeWidth={.3} />
        {/* Tramos más gruesos y desparejos: le dan el aire de pieza armada. */}
        <circle className="ga-juke-molding-seg" r={MOLDING.to + .35} strokeWidth={.9} />
      </g>
      <g key={current.id} className="ga-juke-spin">
        {dialOffsets(games.length, GAME.reach, true).map(offset => {
          const game = games[wrap(gameTurn + offset, games.length)];
          const on = offset === 0;
          return <g key={gameTurn + offset} className="ga-juke-slot" style={turnTo(offset, GAME.step)}
            role="option" aria-selected={on} aria-label={game.name} data-on={on || undefined} onClick={() => onGame(offset)}>
            <g clipPath={`url(#${id}-${on ? "lifted" : "game"})`}>
              <SliceArt game={game} own={pictureOf(game)} half={gameHalf} />
            </g>
            <path className="ga-juke-edge ga-juke-morph" d={on ? liftedShape : gameShape} style={shape(on ? liftedShape : gameShape)} />
          </g>;
        })}
      </g>
      {/* El puntaje del elegido, una pieza más de la moldura. */}
      {score ? <g className="ga-juke-score" role="img" aria-label={`${t("colJukeFactScore")}: ${score}%`}>
        <path className="ga-juke-score-plate" d={scoreArc} />
        <text dominantBaseline="central"><textPath href={`#${id}-score`} startOffset="50%" textAnchor="middle">★ {score}%</textPath></text>
      </g> : null}
    </g>

    <g role="listbox" aria-label={t("colJukeGenres")} onWheel={wheel(onGenre)} onPointerMove={onGenreHover} onPointerLeave={onGenreLeave}>
      <circle className="ga-juke-track ga-juke-morph" data-dial="genres" r={(size.genre.from + size.genre.to) / 2} style={ring(size.genre)} />
      {dialOffsets(genres.length, GENRE.reach).filter(offset => offset >= GENRE.first).map(offset => {
        const genre = genres[wrap(genreTurn + offset, genres.length)];
        const icon = genreIcon(genre.id);
        const on = offset === 0;
        return <g key={genreTurn + offset} className="ga-juke-slot" style={turnTo(offset, GENRE.step)}
          role="option" aria-selected={on} aria-label={genre.name} data-on={on || undefined} onClick={() => onGenre(offset)}>
          <title>{genre.name}</title>
          <path className="ga-juke-wedge ga-juke-morph" d={genreShape} style={shape(genreShape)} />
          {/* El símbolo, parado sobre el centro del dial: su base mira a la esquina, en cualquier posición. */}
          <g className="ga-juke-icon ga-juke-morph" style={{ transform: `translate(${size.icon.at}px, 0) rotate(90deg) scale(${size.icon.scale})` }}>
            {icon ? <image href={icon} x={-3.5} y={-3.5} width={7} height={7} /> : <circle r={2} />}
          </g>
          {/* Encima, el nombre, siguiendo la curva. */}
          <text className="ga-juke-label"><textPath href={`#${id}-label`} startOffset="50%" textAnchor="middle" textLength={genre.name.length * 1.25 > room ? room : undefined} lengthAdjust="spacingAndGlyphs">{genre.name}</textPath></text>
        </g>;
      })}
    </g>
  </svg>;
}

/**
 * El arte de un gajo: siempre una carta vertical. La del jugador, si puso una vertical; si no, la de Steam. Solo cuando
 * el juego no tiene ninguna se usa una imagen apaisada, con el logo encima.
 */
function SliceArt({ game, own, half }: { game: CatalogGame; own?: string; half: number }) {
  const card = usePortraitArtwork(game);
  // El gajo dibuja en SVG, que no dice el tamaño de la imagen: se la carga aparte para saber si sirve.
  useEffect(() => {
    if (!card.source) return;
    const probe = new Image();
    probe.onload = () => card.onLoad({ currentTarget: probe } as unknown as SyntheticEvent<HTMLImageElement>);
    probe.onerror = () => card.onError();
    probe.src = card.source;
    return () => { probe.onload = probe.onerror = null; };
  }, [card.source]);
  const [ownTall, setOwnTall] = useState("");
  useEffect(() => {
    if (!own) return;
    const probe = new Image();
    probe.onload = () => { if (isPortraitArtwork(probe.naturalWidth, probe.naturalHeight)) setOwnTall(own); };
    probe.src = own;
    return () => { probe.onload = null; };
  }, [own]);
  const wide = game.app_id ? steam(game.app_id, "library_hero.jpg") : undefined;
  const others = [own, wide, game.header_image ?? undefined].filter((source): source is string => Boolean(source));
  const [failed, setFailed] = useState<readonly string[]>([]);
  const [noLogo, setNoLogo] = useState(false);
  const tall = own && ownTall === own ? own : card.loaded ? card.source ?? undefined : undefined;
  const source = tall ?? (card.exhausted && !card.waiting ? others.find(item => !failed.includes(item)) : undefined);
  const radians = half * Math.PI / 180;
  const width = 2 * ART.to * Math.sin(radians);
  const inner = ART.from * Math.cos(radians);
  const height = ART.to - inner;
  // La caja del gajo, con su «arriba» hacia afuera.
  return <g transform={`translate(${(ART.to + inner) / 2} 0) rotate(90)`}>
    <rect className="ga-juke-blank" x={-width / 2} y={-height / 2} width={width} height={height} />
    {source ? <image href={source} x={-width / 2} y={-height / 2} width={width} height={height} preserveAspectRatio="xMidYMid slice" onError={() => setFailed(was => [...was, source])} /> : null}
    {/* Las cartas ya traen su título; solo la apaisada de Steam y el gajo vacío lo necesitan. */}
    {source && source !== wide ? null : <>
      <rect className="ga-juke-veil" x={-width / 2} y={-height / 2} width={width} height={height * .55} />
      {source && game.app_id && !noLogo
        ? <image href={steam(game.app_id, "logo.png")} x={-width * .36} y={-height / 2 + 5} width={width * .72} height={height * .32} preserveAspectRatio="xMidYMid meet" onError={() => setNoLogo(true)} />
        : <text className="ga-juke-title" y={-height / 2 + 9} textAnchor="middle" textLength={game.name.length > 14 ? width * .74 : undefined} lengthAdjust="spacingAndGlyphs">{game.name}</text>}
    </>}
  </g>;
}
