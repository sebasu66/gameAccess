import { useEffect, useId, useState, type CSSProperties, type SyntheticEvent, type WheelEvent } from "react";
import { edgeColors } from "../../CatalogSpotlight";
import { usePortraitArtwork } from "../../GameArt";
import { useI18n } from "../../i18n";
import { isPortraitArtwork } from "../../libraryArtwork";
import { genreIcon } from "../../libraryGenres";
import type { CatalogGame } from "../../types";
import { JukeboxMeter, JukeboxScore, MOLDING } from "./JukeboxMeter";
import { dialOffsets, sector, wrap } from "./jukeboxMath";

/**
 * Los dos diales de la rocola, dibujados en un solo plano: el centro está en la esquina de abajo a la izquierda y se ve
 * un cuarto. Adentro, el de géneros; afuera y más atrás, el de los juegos del género. Cada lugar es un gajo. Las
 * medidas son centésimas del alto de la escena (las unidades del `viewBox`).
 *
 * Se acomodan según cuál se está usando (Seba, 2026-12-10): eligiendo género, su anillo es ancho y el círculo de la
 * esquina, chico; si no, el anillo se angosta para darle lugar a la imagen de la esquina.
 */
export const DIAL = 71;
export const SIZES = {
  genres: { hub: 22, genre: { from: 22.5, to: 41 }, game: { from: 42, to: 63, lift: 69 }, icon: { at: 29.5, scale: .95 } },
  games: { hub: 27, genre: { from: 27.5, to: 38.5 }, game: { from: 39.5, to: 63, lift: 69 }, icon: { at: 33, scale: .75 } },
} as const;
export type DialFocus = keyof typeof SIZES;
/**
 * Con los diales ilustrados la esquina no cambia de tamaño: no tiene más detalle que mostrar al agrandarse. Eligiendo
 * género, su anillo se ensancha solo hacia afuera y los símbolos se corren sin cambiar de tamaño.
 */
const STEADY = {
  genres: { hub: SIZES.games.hub, genre: { from: SIZES.games.genre.from, to: SIZES.genres.genre.to }, game: SIZES.genres.game, icon: { at: 31.8, scale: SIZES.games.icon.scale } },
  games: SIZES.games,
};
export const sizesOf = (focus: DialFocus, steady: boolean) => (steady ? STEADY : SIZES)[focus];
/** Dónde queda el elegido: arriba y un poco a la derecha, apuntando a la ficha. */
const POINTER = 55;
/** Seis géneros a la vista, y el de más abajo termina justo en el piso: tres gajos y medio entran bajo el puntero. */
const GENRE = { step: POINTER / 3.5, reach: 3, first: -2 };
/** Por dónde corre el nombre de un género: un arco cerca del borde de afuera del gajo. */
const LABEL = SIZES.genres.genre.to - 5;
/** En el cuarto que se ve entran cuatro cartas enteras y de las dos de las puntas asoma apenas un filo (Seba, 2026-12-10). */
export const GAME = { step: 20.5, reach: 6 };
/** Lo mínimo entre dos pasos de la rueda: corto, para que girar se sienta inmediato. */
const WHEEL_PAUSE = 60;
const steam = (appId: number, file: string) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/${file}`;
const turnTo = (offset: number, step: number) => ({ "--ga-juke-angle": `${POINTER - offset * step}deg` }) as CSSProperties;

export interface DialGenre { id: string; name: string }

/** Hasta dónde llega la rueda para los juegos, medido desde la esquina: bastante más allá de las cartas. */
const WHEEL_REACH = 84;
let lastWheel = 0;
/**
 * La rueda vale en dos zonas anchas, no solo encima de las franjas dibujadas: en el círculo de la esquina (la imagen y
 * el anillo) cambia el género, y de ahí hasta un poco afuera del dial, el juego.
 */
export const dialWheel = (genreEdge: number, onGenre: (by: number) => void, onGame: (by: number) => void) => (event: WheelEvent<HTMLElement>) => {
  const dial = event.currentTarget.querySelector(".ga-juke-dials")?.getBoundingClientRect();
  if (!dial) return;
  const from = Math.hypot(event.clientX - dial.left, dial.bottom - event.clientY) / (dial.width / DIAL);
  if (from > WHEEL_REACH || event.timeStamp - lastWheel < WHEEL_PAUSE) return;
  lastWheel = event.timeStamp;
  (from <= genreEdge + 1 ? onGenre : onGame)(Math.sign(event.deltaY));
};

export default function JukeboxDials({ focus, steady, genres, genreTurn, onGenre, onGenreHover, onGenreLeave, games, gameTurn, onGame, pictureOf }: {
  focus: DialFocus;
  /** La esquina se queda de un mismo tamaño. */
  steady: boolean;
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
  const size = sizesOf(focus, steady);
  const genreHalf = GENRE.step / 2 - .25, gameHalf = GAME.step / 2 - .3;
  const genreShape = sector(size.genre.from, size.genre.to, genreHalf);
  const gameShape = sector(size.game.from, size.game.to, gameHalf);
  const liftedShape = sector(size.game.from, size.game.lift, gameHalf);
  // La forma va como estilo (`d: path()`), que es lo que permite que el cambio de tamaño se anime.
  /** El turno de una línea al dibujarse al abrir: en el orden en que se arman los diales (flavor-terminal.css). */
  const drawn = (turn: number) => ({ "--ga-juke-i": turn }) as CSSProperties;
  const shape = (path: string) => ({ d: `path("${path}")` }) as CSSProperties;
  const ring = ({ from, to }: { from: number; to: number }) => ({ r: `${(from + to) / 2}px`, strokeWidth: to - from }) as CSSProperties;
  const chosen = games[wrap(gameTurn, games.length)];
  const score = chosen?.steam_review_score ? Math.round(chosen.steam_review_score) : null;
  const labelEnd = (degrees: number) => `${(LABEL * Math.cos(degrees * Math.PI / 180)).toFixed(3)} ${(LABEL * Math.sin(degrees * Math.PI / 180)).toFixed(3)}`;
  /** Lo que mide el arco de un gajo: un nombre más largo se aprieta para entrar. */
  const room = LABEL * genreHalf * 2 * Math.PI / 180 - 1.2;

  // Los degradés del dial. El aspecto (sus colores) lo pone el sabor; acá solo se dice por dónde corren.
  const paints = { "--ga-juke-glass": `url("#${id}-glass")`, "--ga-juke-glass-on": `url("#${id}-on")`, "--ga-juke-rim": `url("#${id}-rim")` } as CSSProperties;
  const around = { gradientUnits: "userSpaceOnUse", cx: 0, cy: 0 } as const;

  return <svg className="ga-juke-dials" viewBox={`0 ${-DIAL} ${DIAL} ${DIAL}`} style={paints}>
    <defs>
      <radialGradient id={`${id}-glass`} {...around} r={DIAL}>
        {[.38, .45, .55, .58].map((at, index) => <stop key={at} offset={at} className={`ga-juke-glass-${index}`} />)}
      </radialGradient>
      <radialGradient id={`${id}-on`} {...around} r={DIAL}>
        {[.38, .42, .51, .56].map((at, index) => <stop key={at} offset={at} className={`ga-juke-on-${index}`} />)}
      </radialGradient>
      <linearGradient id={`${id}-rim`} gradientUnits="userSpaceOnUse" x1={0} y1={-DIAL} x2={DIAL} y2={0}>
        {[0, .22, .42, .66, .84, 1].map((at, index) => <stop key={at} offset={at} className={`ga-juke-rim-${index}`} />)}
      </linearGradient>
      <clipPath id={`${id}-game`}><path className="ga-juke-morph" d={gameShape} style={shape(gameShape)} /></clipPath>
      <clipPath id={`${id}-lifted`}><path className="ga-juke-morph" d={liftedShape} style={shape(liftedShape)} /></clipPath>
      <path id={`${id}-label`} d={`M ${labelEnd(-genreHalf)} A ${LABEL} ${LABEL} 0 0 1 ${labelEnd(genreHalf)}`} />
    </defs>

    <g className="ga-juke-games" role="listbox" aria-label={t("colJukeGames", { genre: current.name })}>
      <circle className="ga-juke-track ga-juke-morph" data-dial="games" r={(size.game.from + size.game.to) / 2} style={ring(size.game)} />
      <g aria-hidden="true">
        <circle className="ga-juke-molding" r={(MOLDING.from + MOLDING.to) / 2} strokeWidth={MOLDING.to - MOLDING.from} />
        <circle className="ga-juke-molding-in" r={MOLDING.from} pathLength={1} style={drawn(0)} />
        <circle className="ga-juke-neon" r={MOLDING.to} pathLength={1} style={drawn(1)} />
      </g>
      <JukeboxMeter score={score} />
      <g key={current.id} className="ga-juke-spin">
        {dialOffsets(games.length, GAME.reach, true).map((offset, index) => {
          const game = games[wrap(gameTurn + offset, games.length)];
          const on = offset === 0;
          return <g key={gameTurn + offset} className="ga-juke-slot" style={turnTo(offset, GAME.step)}
            role="option" aria-selected={on} aria-label={game.name} data-on={on || undefined} onClick={() => onGame(offset)}>
            <g clipPath={`url(#${id}-${on ? "lifted" : "game"})`}>
              <SliceArt game={game} own={pictureOf(game)} half={gameHalf} from={size.game.from} to={on ? size.game.lift : size.game.to} />
            </g>
            <path className="ga-juke-edge ga-juke-morph" pathLength={1} d={on ? liftedShape : gameShape} style={{ ...shape(on ? liftedShape : gameShape), ...drawn(2 + index) }} />
          </g>;
        })}
      </g>
      <JukeboxScore score={score} label={t("colJukeFactScore")} chosen={{ at: POINTER, half: gameHalf, top: size.game.lift }} />
    </g>

    <g className="ga-juke-genres" role="listbox" aria-label={t("colJukeGenres")} onPointerMove={onGenreHover} onPointerLeave={onGenreLeave}>
      <circle className="ga-juke-track ga-juke-morph" data-dial="genres" r={(size.genre.from + size.genre.to) / 2} style={ring(size.genre)} />
      <circle className="ga-juke-neon ga-juke-morph" aria-hidden="true" r={size.genre.to + .7} pathLength={1} style={{ r: `${size.genre.to + .7}px`, ...drawn(9) } as CSSProperties} />
      {dialOffsets(genres.length, GENRE.reach).filter(offset => offset >= GENRE.first).map((offset, index) => {
        const genre = genres[wrap(genreTurn + offset, genres.length)];
        const icon = genreIcon(genre.id);
        const on = offset === 0;
        return <g key={genreTurn + offset} className="ga-juke-slot" style={turnTo(offset, GENRE.step)}
          role="option" aria-selected={on} aria-label={genre.name} data-on={on || undefined} onClick={() => onGenre(offset)}>
          <title>{genre.name}</title>
          <path className="ga-juke-wedge ga-juke-morph" pathLength={1} d={genreShape} style={{ ...shape(genreShape), ...drawn(10 + index) }} />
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

/** En cuántos tramos se lee cada costado de una carátula. */
const EDGE_STEPS = 8;
type Sides = { left: string[]; right: string[] };
/** Los colores ya leídos: al girar, un gajo que vuelve no parpadea. */
const sidesOf = new Map<string, Sides>();

/** Los colores de los dos costados de la carátula; nada mientras se leen, o si su servidor no deja leerla. */
function useSides(url?: string): Sides | undefined {
  const [, read] = useState(0);
  useEffect(() => {
    if (!url || sidesOf.has(url)) return;
    let live = true;
    void edgeColors(url, .02, undefined, EDGE_STEPS).then(found => {
      if (!found) return;
      sidesOf.set(url, found);
      if (live) read(times => times + 1);
    });
    return () => { live = false; };
  }, [url]);
  return url ? sidesOf.get(url) : undefined;
}

/**
 * El arte de un gajo: siempre una carta vertical. La del jugador, si puso una vertical; si no, la de Steam. Solo cuando
 * el juego no tiene ninguna se usa una imagen apaisada, con el logo encima.
 */
function SliceArt({ game, own, half, from, to }: { game: CatalogGame; own?: string; half: number; from: number; to: number }) {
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
  const sides = useSides(tall);
  const paint = useId();
  const radians = half * Math.PI / 180;
  const width = 2 * to * Math.sin(radians);
  const inner = from * Math.cos(radians);
  const top = to - .5;
  const height = top - inner;
  // La caja del gajo, con su «arriba» hacia afuera.
  return <g transform={`translate(${(top + inner) / 2} 0) rotate(90)`}>
    <rect className="ga-juke-blank" x={-width / 2} y={-height / 2} width={width} height={height} />
    {/* La carta entra entera en el alto del gajo; a cada costado sigue el color de ese borde, tramo por tramo.
        Mientras se lee (o si no se puede), ella misma apagada. */}
    {sides ? (["left", "right"] as const).map(side => <g key={side}>
      <linearGradient id={`${paint}-${side}`} x1={0} y1={0} x2={0} y2={1}>
        {sides[side].map((colour, index) => <stop key={index} offset={(index + .5) / EDGE_STEPS} stopColor={colour} />)}
      </linearGradient>
      <rect x={side === "left" ? -width / 2 : 0} y={-height / 2} width={width / 2} height={height} fill={`url("#${paint}-${side}")`} />
    </g>) : source ? <image className={tall ? "ga-juke-art-fill" : undefined} href={source} x={-width / 2} y={-height / 2} width={width} height={height} preserveAspectRatio="xMidYMid slice" onError={() => setFailed(was => [...was, source])} /> : null}
    {tall ? <image className="ga-juke-card" href={tall} x={-width / 2} y={-height / 2} width={width} height={height} preserveAspectRatio="xMidYMid meet" /> : null}
    {/* Las cartas ya traen su título; solo la apaisada de Steam y el gajo vacío lo necesitan. */}
    {source && source !== wide ? null : <>
      <rect className="ga-juke-veil" x={-width / 2} y={-height / 2} width={width} height={height * .55} />
      {source && game.app_id && !noLogo
        ? <image href={steam(game.app_id, "logo.png")} x={-width * .36} y={-height / 2 + 5} width={width * .72} height={height * .32} preserveAspectRatio="xMidYMid meet" onError={() => setNoLogo(true)} />
        : <text className="ga-juke-title" y={-height / 2 + 9} textAnchor="middle" textLength={game.name.length > 14 ? width * .74 : undefined} lengthAdjust="spacingAndGlyphs">{game.name}</text>}
    </>}
  </g>;
}
