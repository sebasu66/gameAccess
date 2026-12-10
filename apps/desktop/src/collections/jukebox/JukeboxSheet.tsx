import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Ellipsis, History, Info, Pause, Play, Tag, Users, Volume2, VolumeX } from "lucide-react";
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
import { SETTLE_MS } from "./jukeboxMath";

/** Cuántas miniaturas entran abajo. */
const SHOTS = 3;
const MODES = [["single_player", "modeSingle"], ["local_coop", "modeCoopLocal"], ["online_coop", "modeCoopOnline"]] as const;

interface Media { video?: string; shots: readonly string[] }
const NO_MEDIA: Media = { shots: [] };

/** El radio por el que pasan las etiquetas, un poco afuera del dial (en unidades de la rocola, desde su centro). */
const CURVE = 84;
/** Dónde va la etiqueta número `step`, contando desde abajo. */
function onCurve(step: number): CSSProperties {
  const y = 20 + step * 6.2;
  return { "--ga-juke-x": Math.sqrt(CURVE * CURVE - y * y), "--ga-juke-y": y } as CSSProperties;
}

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
    const demo = () => { if (alive && uiDemo()) setMedia({ shots: ["library_hero.jpg", "capsule_616x353.jpg", "header.jpg"].map(file => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/${file}`) }); };
    if (!wanted) return;
    void loadDetails(game.id, game).then(details => {
      const shots = (details.steam?.screenshots ?? []).map(shot => shot.full ?? shot.thumbnail).filter((url): url is string => Boolean(url));
      const movie = selectSteamTrailer(details.steam?.movies);
      if (!shots.length && !movie && uiDemo()) demo();
      else if (alive) setMedia({ video: steamTrailerSource(movie), shots: shots.slice(0, SHOTS) });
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
export default function JukeboxSheet({ game, genre }: { game: CatalogGame; genre: string }) {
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
  const [muted, setMuted] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const trailer = broken ? undefined : media.video;
  useSteamTrailer(video, trailer, Boolean(trailer), game.app_id, () => { setBroken(true); setPlaying(false); });
  const play = () => {
    const player = video.current;
    if (!player) return;
    setChosen(null);
    setPlaying(true);
    // Si el equipo no deja arrancar con sonido, arranca en silencio.
    void player.play().catch(() => { player.muted = true; setMuted(true); void player.play().catch(() => setPlaying(false)); });
  };
  const stop = () => { video.current?.pause(); setPlaying(false); };

  const entry = useLibraryEntry(game.app_id ?? undefined);
  const steamLast = game.app_id ? loadPlaytime()[game.app_id]?.last_played : 0;
  const since = ago(entry?.last_played || (steamLast ? new Date(steamLast * 1000).toISOString() : undefined), localeTag);
  const modes = MODES.filter(([feature]) => gameMatchesLibraryFeature(game, feature)).map(([, label]) => t(label));
  const facts = [
    { Icon: Tag, name: t("colJukeFactGenre"), value: genre },
    // Un modo por pastilla: juntos hacían una mucho más larga que las otras.
    ...modes.map(value => ({ Icon: Users, name: t("colJukeFactPlayers"), value })),
    since ? { Icon: History, name: t("colJukeFactLast"), value: since } : null,
  ].filter(fact => fact !== null);

  return <>
    <div className="ga-juke-about">
      {/* La descripción va en la esquina y el logo a su lado: ahí no queda apretado (Seba, 2026-12-10). */}
      {/* Siempre está, aunque el texto todavía no haya llegado: así el logo aparece ya en su lugar. */}
      <p className="ga-juke-text" data-empty={!text || undefined}>{text}</p>
      <h3 className="ga-juke-logo"><RaceLogo appId={game.app_id} name={game.name} /></h3>
    </div>

    {/* Detrás de la interfaz, en la ventana de la imagen de fondo. */}
    <div className="ga-juke-window ga-juke-screen">
      {trailer ? <video ref={video} data-on={playing || undefined} muted={muted} loop playsInline preload="auto" tabIndex={-1} onCanPlay={() => setLoaded(true)} /> : null}
      {chosen ? <img key={chosen} src={chosen} alt="" draggable={false} /> : null}
    </div>
    {trailer && loaded && !playing ? <button type="button" className="ga-juke-play" aria-label={t("colJukeVideoPlay")} title={t("colJukeVideoPlay")} onClick={play}><Play aria-hidden="true" /></button> : null}
    {playing ? <div className="ga-juke-controls">
      <GaIconButton className="ga-juke-sound" icon={<Pause size={18} aria-hidden="true" />} label={t("colJukeVideoStop")} onClick={stop} />
      <GaIconButton className="ga-juke-sound" icon={muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
        label={t(muted ? "colJukeSoundOn" : "colJukeSoundOff")} onClick={() => setMuted(was => !was)} />
    </div> : null}

    <div className="ga-juke-collage">
      {/* Cada miniatura tiene su lugar desde que se sabe cuántas son: las que llegan no corren a las otras. */}
      {media.shots.map((url, index) => shots.includes(url) ? <button key={url} type="button" className="ga-juke-shot" aria-pressed={chosen === url} aria-label={t("colJukeShot", { n: index + 1 })}
        onClick={() => { stop(); setChosen(was => was === url ? null : url); }}>
        <img src={url} alt="" draggable={false} />
      </button> : <span key={url} className="ga-juke-shot-gap" aria-hidden="true" />)}
    </div>

    {/* Las etiquetas, una arriba de otra, acompañando la curva del dial de juegos. */}
    <ul className="ga-juke-facts">
      {facts.map(({ Icon, name, value }, index) => <li key={value} title={name} style={onCurve(facts.length - 1 - index)}><Icon aria-label={name} /><b>{value}</b></li>)}
    </ul>

    <div className="ga-juke-foot">
      <button type="button" className="ga-juke-go" onClick={() => owned ? void services.play(game) : services.details(game)}>
        {owned ? <Play aria-hidden="true" fill="currentColor" /> : <Info aria-hidden="true" />}
        <span>{t(owned ? "flipPlay" : "colArchSheet")}</span>
      </button>
      {owned ? <button type="button" className="ga-juke-more" aria-label={t(entry ? "flipManage" : "infoMenu")} title={t(entry ? "flipManage" : "infoMenu")} onClick={() => entry ? manageGame(game.app_id, game.id) : services.details(game)}>
        <Ellipsis aria-hidden="true" />
      </button> : <p className="ga-juke-note">{t("colNotOwned")}</p>}
    </div>
  </>;
}
