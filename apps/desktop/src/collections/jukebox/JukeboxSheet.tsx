import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Ellipsis, History, Info, Play, Tag, Users } from "lucide-react";
import { loadDetails } from "../../api";
import { GaIconButton } from "../../components/ga/Buttons";
import { uiDemo } from "../../devDemo/uiDemo";
import { useI18n } from "../../i18n";
import { gameMatchesLibraryFeature } from "../../libraryCapabilities";
import { useLibraryEntry } from "../../libraryScan";
import { manageGame } from "../../manageGame";
import { ago } from "../../relativeTime";
import { loadPlaytime } from "../../steamPlaytime";
import { selectSteamTrailer, steamTrailerSource } from "../../steamTrailer";
import type { CatalogGame } from "../../types";
import { useSteamTrailer } from "../../useSteamTrailer";
import { RaceLogo, useGameText } from "../CollectionRace";
import { useCollectionPage } from "../collectionPageServices";
import { loadImage } from "./jukeboxLoad";
import JukeboxPadHelp, { JukeboxPadKey } from "./JukeboxPadHelp";
import JukeboxVideoBar, { type VideoOptions } from "./JukeboxVideoBar";
import { SETTLE_MS } from "./jukeboxMath";
import { useJukeboxPad } from "./useJukeboxPad";

/** Cuántas miniaturas entran abajo. */
const SHOTS = 3;
/** Cuánto espera para volver a empezar un video que terminó solo. */
const REPLAY_MS = 15_000;
/** La cuenta atrás de la presentación, y cuánto se muestra un juego que no tiene video. */
const COUNT_FROM = 5, STILL_MS = 8000;
const MODES = [["single_player", "modeSingle"], ["local_coop", "modeCoopLocal"], ["online_coop", "modeCoopOnline"]] as const;

interface Media { video?: string; shots: readonly string[]; ready?: boolean }
const NO_MEDIA: Media = { shots: [] };

/** A qué altura va la etiqueta número `step`, contando desde abajo. El lugar a lo ancho lo saca el CSS del dial. */
function onCurve(step: number): CSSProperties {
  return { "--ga-juke-y": 22 + step * 5.6 } as CSSProperties;
}

/** El borde de «Jugar»: abierto a la izquierda y, a la derecha, con apenas las puntas de las esquinas recortadas. */
const FRAME = "M0 1.2H35.4L36.8 2.6V15.4L35.4 16.8H0";

/** Falso mientras se gira (no se pide nada); verdadero al quedarse en un juego. */
function useSettled(): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);
  return settled;
}

/** Las capturas, una por una a medida que llegan. Al pasar a otro juego, la que venía en camino se corta. */
function useShots(urls: readonly string[]): readonly string[] {
  const [arrived, setArrived] = useState<readonly string[]>([]);
  const wanted = urls.join("|");
  useEffect(() => {
    const control = new AbortController();
    setArrived([]);
    void (async () => {
      for (const url of urls) {
        const image = await loadImage(url, control.signal);
        if (control.signal.aborted) return;
        if (image) setArrived(was => [...was, url]);
      }
    })();
    return () => control.abort();
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  return arrived;
}

/** El video y las capturas de la tienda de Steam del elegido; en la maqueta del navegador, capturas de muestra. */
function useMedia(game: CatalogGame, wanted: boolean): Media {
  const [media, setMedia] = useState<Media>(NO_MEDIA);
  useEffect(() => {
    let alive = true;
    // En la maqueta no hay datos de la tienda: se usan otras imágenes del mismo juego para ver la composición.
    const demo = () => { if (alive) setMedia(!uiDemo() ? { shots: [], ready: true } : { ready: true, shots: ["library_hero.jpg", "capsule_616x353.jpg", "header.jpg"].map(file => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/${file}`) }); };
    if (!wanted) return;
    void loadDetails(game.id, game).then(details => {
      const shots = (details.steam?.screenshots ?? []).map(shot => shot.full ?? shot.thumbnail).filter((url): url is string => Boolean(url));
      const movie = selectSteamTrailer(details.steam?.movies);
      if (!shots.length && !movie && uiDemo()) demo();
      else if (alive) setMedia({ video: steamTrailerSource(movie), shots: shots.slice(0, SHOTS), ready: true });
    }).catch(demo);
    return () => { alive = false; };
  }, [game.id, wanted]);
  return media;
}

/**
 * Lo que se ve del juego elegido sobre su imagen de fondo, sin recuadros (Seba, 2026-12-10): arriba su descripción y su
 * logo; junto al dial, las etiquetas y el botón de jugar; abajo a la derecha, las miniaturas. El video no tiene recuadro
 * propio: cuando termina de cargar aparece un play en el centro, y se reproduce en el lugar de la imagen de fondo.
 */
export default function JukeboxSheet({ game, genre, options, onOptions, nextName, onStep, onGenre, onPlaying }: {
  game: CatalogGame; genre: string;
  onGenre: (by: number) => void;
  options: VideoOptions; onOptions: (change: Partial<VideoOptions>) => void;
  /** El juego que sigue en el dial; nada si el género tiene uno solo. */
  nextName?: string; onStep: (by: number) => void;
  /** Avisa si el video está andando, para que los diales le hagan lugar. */
  onPlaying: (playing: boolean) => void;
}) {
  const { t, localeTag } = useI18n();
  const services = useCollectionPage();
  const owned = services.owned(game);
  const settled = useSettled();
  const text = useGameText(settled ? game : null);
  const media = useMedia(game, settled);
  const shots = useShots(media.shots);

  /** La captura que se puso en grande, tocándola. */
  const [chosen, setChosen] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [broken, setBroken] = useState(false);
  const { loop, show, muted, volume } = options;
  /** Terminó solo y va a volver a empezar. */
  const [again, setAgain] = useState(false);
  /** Los segundos que faltan para pasar al siguiente, en la presentación. */
  const [count, setCount] = useState<number | null>(null);
  /** Lo pausó el jugador: no se arranca solo. */
  const [paused, setPaused] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const trailer = broken ? undefined : media.video;
  useSteamTrailer(video, trailer, Boolean(trailer), game.app_id, () => { setBroken(true); setPlaying(false); });
  const play = () => {
    const player = video.current;
    if (!player) return;
    setChosen(null);
    setPlaying(true);
    setAgain(false);
    setCount(null);
    setPaused(false);
    // Si el equipo no deja arrancar con sonido, arranca en silencio.
    void player.play().catch(() => { player.muted = true; onOptions({ muted: true }); void player.play().catch(() => setPlaying(false)); });
  };
  const stop = () => { video.current?.pause(); setPlaying(false); setAgain(false); setCount(null); setPaused(true); };
  const ended = () => {
    setPlaying(false);
    if (show) setCount(COUNT_FROM);
    else setAgain(true);
  };
  useEffect(() => { if (video.current) video.current.volume = volume; }, [volume, loaded]);
  useEffect(() => { onPlaying(playing); }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onPlaying(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!again || show) return;
    const timer = setTimeout(play, REPLAY_MS);
    return () => clearTimeout(timer);
  }, [again, show]); // eslint-disable-line react-hooks/exhaustive-deps
  // En la presentación el video arranca solo.
  useEffect(() => {
    if (show && loaded && trailer && !playing && !paused && count === null) play();
  }, [show, loaded, trailer]); // eslint-disable-line react-hooks/exhaustive-deps
  // Un juego sin video se muestra un rato y la presentación sigue.
  useEffect(() => {
    if (!show || !media.ready || trailer || paused) return;
    const timer = setTimeout(() => setCount(COUNT_FROM), STILL_MS);
    return () => clearTimeout(timer);
  }, [show, media.ready, trailer, paused]);
  useEffect(() => {
    if (count === null) return;
    if (!show) { setCount(null); return; }
    const timer = setTimeout(() => {
      if (count > 1) setCount(count - 1);
      else if (nextName) { setCount(null); onStep(1); }
      else play();
    }, 1000);
    return () => clearTimeout(timer);
  }, [count, show]); // eslint-disable-line react-hooks/exhaustive-deps

  const entry = useLibraryEntry(game.app_id ?? undefined);
  const press = () => owned ? void services.play(game) : services.details(game);
  const toggleVideo = () => { if (!trailer || !loaded) return; if (playing) stop(); else play(); };
  const turnVolume = (by: number) => onOptions({ volume: Math.min(1, Math.max(0, Math.round(((options.muted ? 0 : options.volume) + by) * 10) / 10)), muted: false });
  const pad = useJukeboxPad({ genre: onGenre, game: onStep, play: press, video: toggleVideo, volume: turnVolume });
  // Con el teclado, sobre la rocola: Enter juega y la barra espaciadora pone o pausa el video.
  const keys = useRef({ press, toggleVideo });
  keys.current = { press, toggleVideo };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.target instanceof HTMLElement) || !event.target.classList.contains("ga-juke")) return;
      if (event.key === "Enter" && !event.repeat) { event.preventDefault(); keys.current.press(); }
      else if (event.key === " ") { event.preventDefault(); keys.current.toggleVideo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const steamLast = game.app_id ? loadPlaytime()[game.app_id]?.last_played : 0;
  const since = ago(entry?.last_played || (steamLast ? new Date(steamLast * 1000).toISOString() : undefined), localeTag);
  const modes = MODES.filter(([feature]) => gameMatchesLibraryFeature(game, feature)).map(([, label]) => t(label));
  const facts = [
    { Icon: Tag, name: t("colJukeFactGenre"), value: genre },
    // Un modo por renglón: juntos hacían uno mucho más largo que los otros.
    ...modes.map(value => ({ Icon: Users, name: t("colJukeFactPlayers"), value })),
    since ? { Icon: History, name: t("colJukeFactLast"), value: since } : null,
  ].filter(fact => fact !== null);

  return <>
    <div className="ga-juke-about">
      {/* La descripción va en la esquina y el logo a su lado: ahí no queda apretado (Seba, 2026-12-10). */}
      {/* Siempre está, aunque el texto todavía no haya llegado: así el logo aparece ya en su lugar. */}
      {/* Un texto largo se hace más ancho, no más alto. */}
      <p className="ga-juke-text" data-empty={!text || undefined} style={{ "--ga-juke-text-wide": Math.min(66, Math.max(42, Math.round((text?.length ?? 0) / 3))) } as CSSProperties}>{text}</p>
      <div className="ga-juke-title">
      <h3 className="ga-juke-logo"><RaceLogo appId={game.app_id} name={game.name} /></h3>
      {/* Administrar es cosa del juego, no de la pantalla: va pegado a su logo (Seba, 2026-12-10). */}
      {owned ? <button type="button" className="ga-juke-more" aria-label={t(entry ? "flipManage" : "infoMenu")} title={t(entry ? "flipManage" : "infoMenu")} onClick={() => entry ? manageGame(game.app_id, game.id) : services.details(game)}>
        <Ellipsis aria-hidden="true" />
      </button> : null}
      </div>
    </div>

    {/* Detrás de la interfaz, en la ventana de la imagen de fondo. */}
    <div className="ga-juke-window ga-juke-screen">
      {trailer ? <video ref={video} data-on={playing || undefined} muted={muted} loop={loop && !show} playsInline preload="auto" tabIndex={-1} onCanPlay={() => setLoaded(true)} onEnded={ended} /> : null}
      {chosen ? <img key={chosen} src={chosen} alt="" draggable={false} /> : null}
    </div>
    {trailer && loaded && !playing ? <button type="button" className="ga-juke-play" aria-label={t("colJukeVideoPlay")} title={t("colJukeVideoPlay")} onClick={play}><Play aria-hidden="true" /><JukeboxPadKey button="X" /></button> : null}
    {/* Si la tienda no tiene video del juego (o falló), un aviso discreto donde estaría el play. */}
    {media.ready && !trailer ? <p className="ga-juke-novideo" role="status">{t("colJukeNoVideo")}</p> : null}
    {count !== null && nextName ? <p className="ga-juke-next" role="status"><b key={count}>{count}</b>{t("colJukeNext", { game: nextName })}</p> : null}
    <JukeboxVideoBar video={Boolean(trailer && loaded)} playing={playing} options={options} onOptions={onOptions} onToggle={toggleVideo} />

    {/* Las etiquetas, una arriba de otra, acompañando la curva del dial de juegos. */}
    <ul className="ga-juke-facts">
      {facts.map(({ Icon, name, value }, index) => <li key={value} title={name} style={onCurve(facts.length - 1 - index)}><Icon aria-label={name} /><b>{value}</b></li>)}
    </ul>

    {/* La franja de abajo (Seba, 2026-12-10): una línea de luz de lado a lado y, a la derecha, «Jugar» junto a las miniaturas. */}
    <JukeboxPadHelp shown={pad} />
    <div className="ga-juke-band" aria-hidden="true" />
    <div className="ga-juke-dock">
      <button type="button" className="ga-juke-go" onClick={press}>
        <svg className="ga-juke-go-frame" viewBox="0 0 38 18" preserveAspectRatio="none" aria-hidden="true">
          <path d={FRAME} vectorEffect="non-scaling-stroke" />
        </svg>
        {owned ? <Play className="ga-juke-go-icon" aria-hidden="true" /> : <Info className="ga-juke-go-icon" aria-hidden="true" />}
        <span>{t(owned ? "flipPlay" : "colArchSheet")}</span>
        <JukeboxPadKey button="A" />
      </button>
      {/* Entre «Jugar» y las miniaturas, un adorno de franjitas en vez de una línea. */}
      <span className="ga-juke-trim" aria-hidden="true" />
      <div className="ga-juke-collage">
        {/* Cada miniatura tiene su lugar desde que se sabe cuántas son: las que llegan no corren a las otras. */}
        {media.shots.map((url, index) => shots.includes(url) ? <button key={url} type="button" className="ga-juke-shot" aria-pressed={chosen === url} aria-label={t("colJukeShot", { n: index + 1 })}
          onClick={() => { stop(); setChosen(was => was === url ? null : url); }}>
          <img src={url} alt="" draggable={false} />
        </button> : <span key={url} className="ga-juke-shot-gap" aria-hidden="true" />)}
      </div>
    </div>
    {owned ? null : <p className="ga-juke-note">{t("colNotOwned")}</p>}
  </>;
}
