import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Ellipsis, History, Info, Play, Tag, Users, Volume2, VolumeX } from "lucide-react";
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
import { SETTLE_MS } from "./jukeboxMath";

/** Cuántas capturas entran en el collage. */
const COLLAGE = 4;
/** Cada cuánto llega lo siguiente, una vez que empezó a cargar. */
const NEXT_MS = 350;
const MODES = [["single_player", "modeSingle"], ["local_coop", "modeCoopLocal"], ["online_coop", "modeCoopOnline"]] as const;
const hero = (game: CatalogGame) => game.app_id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/library_hero.jpg` : game.header_image ?? undefined;

interface Media { video?: string; poster?: string; shots: readonly string[] }
const NO_MEDIA: Media = { shots: [] };

/** El radio por el que pasan las etiquetas, un poco afuera del dial (en unidades de la rocola, desde su centro). */
const CURVE = 84;
/** Dónde va la etiqueta número `step`, contando desde abajo. */
function onCurve(step: number): CSSProperties {
  const y = 20 + step * 6.2;
  return { "--ga-juke-x": Math.sqrt(CURVE * CURVE - y * y), "--ga-juke-y": y } as CSSProperties;
}

/**
 * Por dónde va la carga del elegido: 0 mientras se gira (no se pide nada), 1 al quedarse quieto (imagen grande, texto y
 * la primera captura), y de ahí una captura más por paso; cuando están todas, el video. Cambiar de juego vuelve a 0.
 */
function useStep(): number {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step > COLLAGE) return;
    const timer = setTimeout(() => setStep(step + 1), step ? NEXT_MS : SETTLE_MS);
    return () => clearTimeout(timer);
  }, [step]);
  return step;
}

/** El video y las capturas de la tienda de Steam del elegido; en la maqueta del navegador, capturas de muestra. */
function useMedia(game: CatalogGame, wanted: boolean): Media {
  const [media, setMedia] = useState<Media>(NO_MEDIA);
  useEffect(() => {
    let alive = true;
    // En la maqueta no hay datos de la tienda: se usan otras imágenes del mismo juego para ver la composición.
    const demo = () => { if (alive && uiDemo()) setMedia({ shots: ["library_hero.jpg", "capsule_616x353.jpg", "header.jpg", "page_bg_generated_v6b.jpg"].map(file => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/${file}`) }); };
    if (!wanted) return;
    void loadDetails(game.id, game).then(details => {
      const shots = (details.steam?.screenshots ?? []).map(shot => shot.full ?? shot.thumbnail).filter((url): url is string => Boolean(url));
      const movie = selectSteamTrailer(details.steam?.movies);
      if (!shots.length && !movie && uiDemo()) demo();
      else if (alive) setMedia({ video: steamTrailerSource(movie), poster: movie?.thumbnail ?? undefined, shots: shots.slice(0, COLLAGE) });
    }).catch(demo);
    return () => { alive = false; };
  }, [game.id, wanted]);
  return media;
}

/**
 * Lo que se ve del juego elegido sobre su imagen de fondo, sin recuadros (Seba, 2026-12-10): su logo arriba, el video arriba a la derecha, debajo un collage de capturas y abajo, junto al dial, las etiquetas y el botón de jugar.
 */
export default function JukeboxSheet({ game, genre }: { game: CatalogGame; genre: string }) {
  const { t, localeTag } = useI18n();
  const services = useCollectionPage();
  const owned = services.owned(game);
  const step = useStep();
  const settled = step > 0;
  const text = useGameText(settled ? game : null);
  const media = useMedia(game, settled);

  /** La captura que se puso en grande, tocándola; sin esto, el video. */
  const [chosen, setChosen] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const [muted, setMuted] = useState(true);
  const video = useRef<HTMLVideoElement>(null);
  const playing = step > COLLAGE && Boolean(media.video) && !broken && !chosen;
  useSteamTrailer(video, media.video, playing, game.app_id, () => setBroken(true));
  const still = settled ? chosen ?? media.poster ?? media.shots[0] ?? hero(game) : undefined;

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
      {text ? <p className="ga-juke-text">{text}</p> : null}
      <h3 className="ga-juke-logo"><RaceLogo appId={game.app_id} name={game.name} /></h3>
    </div>

    <div className="ga-juke-video">
      {playing
        ? <video ref={video} poster={media.poster} autoPlay muted={muted} loop playsInline tabIndex={-1} />
        : still ? <img key={still} src={still} alt="" draggable={false} /> : null}
      {playing ? <GaIconButton className="ga-juke-sound" icon={muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
        label={t(muted ? "colJukeSoundOn" : "colJukeSoundOff")} onClick={() => setMuted(was => !was)} /> : null}
    </div>

    <div className="ga-juke-collage">
      {media.shots.slice(0, step).map((url, index) => <button key={url} type="button" className="ga-juke-shot" aria-pressed={chosen === url} aria-label={t("colJukeShot", { n: index + 1 })}
        onClick={() => setChosen(was => was === url ? null : url)}>
        <img src={url} alt="" draggable={false} />
      </button>)}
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
