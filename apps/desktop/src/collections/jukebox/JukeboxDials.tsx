import { useId, useState, type CSSProperties, type WheelEvent } from "react";
import { useI18n } from "../../i18n";
import { genreIcon } from "../../libraryGenres";
import type { CatalogGame } from "../../types";
import { dialOffsets, sector, wrap } from "./jukeboxMath";

/**
 * Los dos diales de la rocola, dibujados en un solo plano: el centro está en la esquina de abajo a la izquierda y se ve
 * un cuarto. Adentro, el de géneros; afuera y más atrás, el de los juegos del género. Cada lugar es un gajo. Las
 * medidas son centésimas del alto de la escena (las unidades del `viewBox`).
 */
export const DIAL = 83;
const GENRE = { from: 32, to: 50, step: 13, reach: 4 };
const GAME = { from: 51, to: 75, lift: 79, step: 18, reach: 3 };
/** Dónde queda el elegido: arriba y un poco a la derecha, apuntando a la ficha. */
const POINTER = 55;
/** Lo mínimo entre dos pasos de la rueda: corto, para que girar se sienta inmediato. */
const WHEEL_PAUSE = 60;

const steam = (appId: number, file: string) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/${file}`;
const turnTo = (offset: number, step: number) => ({ "--ga-juke-angle": `${POINTER - offset * step}deg` }) as CSSProperties;

export interface DialGenre { id: string; name: string }

let lastWheel = 0;
const wheel = (spin: (by: number) => void) => (event: WheelEvent) => {
  if (event.timeStamp - lastWheel < WHEEL_PAUSE) return;
  lastWheel = event.timeStamp;
  spin(Math.sign(event.deltaY));
};

export default function JukeboxDials({ genres, genreTurn, onGenre, games, gameTurn, onGame, pictureOf }: {
  genres: readonly DialGenre[]; genreTurn: number; onGenre: (by: number) => void;
  games: readonly CatalogGame[]; gameTurn: number; onGame: (by: number) => void;
  /** La imagen que el jugador le puso a un juego, si le puso una. */
  pictureOf: (game: CatalogGame) => string | undefined;
}) {
  const { t } = useI18n();
  const id = useId().replace(/:/g, "");
  const current = genres[wrap(genreTurn, genres.length)];
  const genreHalf = GENRE.step / 2 - .25, gameHalf = GAME.step / 2 - .3;
  const genreShape = sector(GENRE.from, GENRE.to, genreHalf);
  const gameShape = sector(GAME.from, GAME.to, gameHalf);
  const liftedShape = sector(GAME.from, GAME.lift, gameHalf);

  return <svg className="ga-juke-dials" viewBox={`0 ${-DIAL} ${DIAL} ${DIAL}`}>
    <defs>
      <clipPath id={`${id}-game`}><path d={gameShape} /></clipPath>
      <clipPath id={`${id}-lifted`}><path d={liftedShape} /></clipPath>
      <path id={`${id}-arc`} d={`M 0 ${-(GAME.lift + .6)} A ${GAME.lift + .6} ${GAME.lift + .6} 0 0 1 ${GAME.lift + .6} 0`} />
    </defs>

    <g role="listbox" aria-label={t("colJukeGames", { genre: current.name })} onWheel={wheel(onGame)}>
      <circle className="ga-juke-track" data-dial="games" r={(GAME.from + GAME.to) / 2} strokeWidth={GAME.to - GAME.from} />
      <circle className="ga-juke-ticks" r={GAME.to + .9} strokeWidth={.9} />
      <g key={current.id} className="ga-juke-spin">
        {dialOffsets(games.length, GAME.reach).map(offset => {
          const game = games[wrap(gameTurn + offset, games.length)];
          const on = offset === 0;
          return <g key={gameTurn + offset} className="ga-juke-slot" style={turnTo(offset, GAME.step)}
            role="option" aria-selected={on} aria-label={game.name} data-on={on || undefined} onClick={() => onGame(offset)}>
            <g clipPath={`url(#${id}-${on ? "lifted" : "game"})`}>
              <SliceArt game={game} own={pictureOf(game)} outer={on ? GAME.lift : GAME.to} half={gameHalf} />
            </g>
            <path className="ga-juke-edge" d={on ? liftedShape : gameShape} />
          </g>;
        })}
      </g>
      <text className="ga-juke-arc"><textPath href={`#${id}-arc`} startOffset="54%">{t("colJukeGames", { genre: current.name })}</textPath></text>
    </g>

    <g role="listbox" aria-label={t("colJukeGenres")} onWheel={wheel(onGenre)}>
      <circle className="ga-juke-track" data-dial="genres" r={(GENRE.from + GENRE.to) / 2} strokeWidth={GENRE.to - GENRE.from} />
      {dialOffsets(genres.length, GENRE.reach).map(offset => {
        const genre = genres[wrap(genreTurn + offset, genres.length)];
        const icon = genreIcon(genre.id);
        const on = offset === 0;
        return <g key={genreTurn + offset} className="ga-juke-slot" style={turnTo(offset, GENRE.step)}
          role="option" aria-selected={on} aria-label={genre.name} data-on={on || undefined} onClick={() => onGenre(offset)}>
          <path className="ga-juke-wedge" d={genreShape} />
          {/* Se corre hasta el medio del gajo y se endereza: el símbolo y el nombre siempre se leen derechos. */}
          <g transform={`translate(${(GENRE.from + GENRE.to) / 2} 0)`}>
            <g className="ga-juke-upright">
              {icon ? <image href={icon} x={-3} y={-5} width={6} height={6} /> : <circle cy={-2} r={1.6} />}
              <text y={4.6} textAnchor="middle" textLength={genre.name.length > 10 ? 10.5 : undefined} lengthAdjust="spacingAndGlyphs">{genre.name}</text>
            </g>
          </g>
        </g>;
      })}
    </g>
  </svg>;
}

/** El arte de un gajo: la imagen apaisada, sin logo, y el logo del juego encima. Si el jugador puso la suya, va sola. */
function SliceArt({ game, own, outer, half }: { game: CatalogGame; own?: string; outer: number; half: number }) {
  const sources = [own, game.app_id ? steam(game.app_id, "library_hero.jpg") : undefined, game.capsule_image ?? undefined, game.header_image ?? undefined].filter((source): source is string => Boolean(source));
  const [failed, setFailed] = useState<readonly string[]>([]);
  const [noLogo, setNoLogo] = useState(false);
  const source = sources.find(item => !failed.includes(item));
  const radians = half * Math.PI / 180;
  const width = 2 * outer * Math.sin(radians);
  const inner = GAME.from * Math.cos(radians);
  const height = outer - inner;
  // La caja del gajo, con su «arriba» hacia afuera.
  return <g transform={`translate(${(outer + inner) / 2} 0) rotate(90)`}>
    <rect className="ga-juke-blank" x={-width / 2} y={-height / 2} width={width} height={height} />
    {source ? <image href={source} x={-width / 2} y={-height / 2} width={width} height={height} preserveAspectRatio="xMidYMid slice" onError={() => setFailed(was => [...was, source])} /> : null}
    <rect className="ga-juke-veil" x={-width / 2} y={-height / 2} width={width} height={height * .55} />
    {!own && game.app_id && !noLogo
      ? <image href={steam(game.app_id, "logo.png")} x={-width * .36} y={-height / 2 + 2} width={width * .72} height={height * .32} preserveAspectRatio="xMidYMid meet" onError={() => setNoLogo(true)} />
      : <text className="ga-juke-title" y={-height / 2 + 5} textAnchor="middle" textLength={game.name.length > 14 ? width * .74 : undefined} lengthAdjust="spacingAndGlyphs">{game.name}</text>}
  </g>;
}
