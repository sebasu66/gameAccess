import { useEffect, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Info, LayoutTemplate, Play } from "lucide-react";
import { ADORN_RATIO } from "../adorn/adorn";
import AdornStage from "../adorn/AdornStage";
import { shortAbout } from "../BigPlayConfirm";
import { GaButton, GaIconButton } from "../components/ga/Buttons";
import { trimmedLogo } from "../DetailSheet";
import { useOwnPictures } from "../gameImages";
import { useI18n } from "../i18n";
import { getSteamStoreMetadata } from "../native";
import { fillGameMarks, hasGameMarks, useGameExtra } from "../adorn/gameMarks";
import SteamCover from "../SteamCover";
import type { CatalogGame } from "../types";
import CollectionGear from "./CollectionGear";
import { useCollectionPage } from "./collectionPageServices";
import { gameKey, openCollectionStudio, type Collection } from "./collections";
import { RaceFlag, SteamMark } from "./raceMarks";
import { RACE_DEFAULT_BARS, raceLook, raceStripes } from "./raceTemplate";
import "./collection-race.css";

/**
 * La distribución **«barras diagonales»** de una colección (maqueta `examples/colecciones/carreras.html` y la imagen de
 * referencia de Seba, 2026-11-29): un banner ancho arriba y, debajo, los juegos en barras inclinadas. Al hacer clic una
 * barra se abre y muestra nombre, descripción, la marca de Steam, Jugar y la ficha. Lo que se ve es una plantilla
 * (raceTemplate.ts) que se cambia en un diálogo (inspector/PiecesInspector.tsx), el que también usa esta vista como
 * muestra de lo que se va armando.
 */
export interface CollectionRaceProps {
  collection: Collection;
  games: readonly CatalogGame[];
  /** Dentro del editor: se ven todas las franjas, las vacías también, y tocar una la elige. */
  preview?: RacePreview;
}

export interface RacePreview {
  stripe: number;
  onStripe: (place: number) => void;
  /** Solo mientras se acomoda el banner: el elemento marcado, elegir otro y arrastrarlo. */
  layer?: string | null;
  onLayer?: (id: string) => void;
  onMove?: (id: string, x: number, y: number) => void;
}

const steamHero = (appId: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`;

export default function CollectionRace({ collection, games, preview }: CollectionRaceProps) {
  const services = useCollectionPage();
  const { t } = useI18n();
  const template = collection.race;
  const setup = template?.setup ?? {};
  const bars = template?.bars ?? RACE_DEFAULT_BARS;
  // Con franjas asignadas mandan ellas, en su orden; sin ninguna, los juegos de la colección como vienen.
  const stripes = raceStripes(template);
  const assigned = stripes.some(key => key !== null);
  const byKey = new Map(games.map(game => [gameKey(game), game]));
  const ordered: ReadonlyArray<CatalogGame | null> = preview ? stripes.map(key => (key === null ? null : byKey.get(key) ?? null))
    : assigned ? stripes.map(key => (key === null ? undefined : byKey.get(key))).filter((game): game is CatalogGame => Boolean(game))
      : games;
  const page = preview ? stripes.length : bars;
  // Como en la referencia, abre la tercera barra: quedan vecinas a los dos lados.
  const opening = (from: number) => Math.min(from + 2, Math.max(from, ordered.length - 1));
  const [start, setStart] = useState(0);
  const [chosen, setActive] = useState(() => opening(0));
  const active = preview ? preview.stripe : Math.min(chosen, Math.max(0, ordered.length - 1));
  // Si cambian los juegos o cuántos entran, la página vuelve al principio en vez de quedar fuera de rango.
  useEffect(() => { setStart(0); setActive(opening(0)); }, [ordered.length, page]);

  const shown = ordered.slice(preview ? 0 : start, (preview ? 0 : start) + page);
  const first = preview ? 0 : start;
  const current = ordered[active] ?? null;
  const pictures = useOwnPictures(shown.map(game => (game ? template?.games?.[gameKey(game)]?.art : undefined)));
  const own = (source: string | undefined) => (source ? pictures.get(source) || undefined : undefined);
  const move = (step: number) => {
    const next = Math.max(0, Math.min(Math.floor((ordered.length - 1) / page) * page, start + step * page));
    setStart(next);
    setActive(opening(next));
  };
  const edit = () => openCollectionStudio(collection.id, "stripes");

  if (!preview && !ordered.length) return <div className="ga-race-empty ga-stack">
    <p>{t(assigned ? "colRaceEmptyStripes" : "colRaceEmpty")}</p>
    <div className="ga-actions"><GaButton variant="primary" icon={<LayoutTemplate size={18} aria-hidden="true" />} onClick={edit}>{t("studioOpen")}</GaButton></div>
  </div>;
  // Sin adorno armado, el banner es la ilustración de Steam del juego abierto.
  const adorn = collection.adorn?.banner;
  const adorned = Boolean(adorn?.layers.length);
  const banner = !adorned && current?.app_id ? steamHero(current.app_id) : undefined;
  const off = (value: boolean | undefined) => (value === false ? "off" : undefined);

  return <div className="ga-race ga-full-view" data-slant={setup.slant} data-height={setup.height} data-reflect={off(setup.reflect)} data-parallax={off(setup.parallax)}>
    <header className="ga-race-banner">
      {adorned ? <AdornStage adorn={adorn!} ratio={ADORN_RATIO.banner} selected={preview?.layer} onSelect={preview?.onLayer} onMove={preview?.onMove} /> : null}
      {banner ? <img key={banner} className="ga-race-picture" src={banner} alt="" draggable={false} /> : null}
      {setup.emblem === false ? null : <div className="ga-race-emblem">
        <span className="ga-race-slash" aria-hidden="true" />
        <span className="ga-race-plate"><RaceFlag /><span className="ga-race-title">{setup.title ?? collection.name}</span></span>
      </div>}
      {preview ? null : <div className="ga-race-tools">
        {ordered.length > page ? <>
          <span className="ga-race-count">{t("colRaceCount", { from: start + 1, to: Math.min(start + page, ordered.length), total: ordered.length })}</span>
          <GaIconButton icon={<ChevronLeft size={18} />} label={t("colRacePrev")} disabled={start === 0} onClick={() => move(-1)} />
          <GaIconButton icon={<ChevronRight size={18} />} label={t("colRaceNext")} disabled={start + page >= ordered.length} onClick={() => move(1)} />
        </> : null}
        <CollectionGear collection={collection} part="banner" />
        <CollectionGear collection={collection} part="view" />
      </div>}
    </header>

    <div className="ga-race-board">
      <CollectionGear collection={collection} part="stripes" className="ga-col-gear-corner" />
      {shown.map((game, slot) => {
        const index = first + slot;
        const on = index === active;
        const open = () => (preview ? preview.onStripe(index) : setActive(index));
        if (!game) return <div key={`empty-${index}`} className="ga-race-slice" data-tone="grafito" data-empty data-on={on || undefined}>
          <button type="button" className="ga-race-game" aria-pressed={on} onClick={open}>
            <span className="ga-race-tag"><span className="ga-race-number">{index + 1}</span><span className="ga-race-label">{t("studioStripeEmpty")}</span></span>
          </button>
        </div>;
        const look = raceLook(template, gameKey(game), index);
        const art = own(look.art) ?? (game.app_id ? steamHero(game.app_id) : undefined);
        const store = setup.store !== false && game.app_id;
        return <div key={game.id} className="ga-race-slice" data-tone={look.tone} data-on={on || undefined} onPointerMove={setup.parallax === false ? undefined : follow} onPointerLeave={rest}>
          <button type="button" className="ga-race-game" aria-pressed={on} aria-label={game.name} onClick={open}>
            {/* La imagen va enderezada adentro de la barra: la barra está inclinada, la imagen no. */}
            <span className="ga-race-art"><RaceArt key={art} src={art} game={game} /></span>
            <span className="ga-race-shade" />
            {on ? null : <span className="ga-race-tag">
              {setup.numbers === false ? null : <span className="ga-race-number">{look.number}</span>}
              <span className="ga-race-label">{game.name}</span>
            </span>}
            {store && !on ? <span className="ga-race-store"><SteamMark label="Steam" /></span> : null}
          </button>
          {on ? <>
            {store ? <span className="ga-race-store is-open"><SteamMark label="Steam" /></span> : null}
            <span className="ga-race-stripes is-top" aria-hidden="true" />
            <span className="ga-race-stripes is-bottom" aria-hidden="true" />
            <div className="ga-race-info">
              <h3 className="ga-race-name"><RaceLogo key={game.id} appId={game.app_id} name={game.name} /></h3>
              {setup.text === false ? null : <RaceText key={`text-${game.id}`} game={game} own={look.text} />}
              {/* En la muestra del editor no hay nada que jugar: sin los botones, el texto entra. */}
              {preview ? null : <div className="ga-actions">
                {services.owned(game) ? <GaButton variant="primary" icon={<Play size={18} aria-hidden="true" />} onClick={() => void services.play(game)}>{t("flipPlay")}</GaButton> : null}
                <GaButton icon={<Info size={18} aria-hidden="true" />} onClick={() => services.details(game)}>{t("infoMenu")}</GaButton>
              </div>}
            </div>
          </> : null}
        </div>;
      })}
    </div>

    <div className="ga-race-floor" aria-hidden="true" />
  </div>;
}

/** El parallax: dónde está el puntero dentro de la barra (de -0,5 a 0,5). La hoja corre la imagen un poco. */
function follow(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse") return;
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--ga-race-mx", ((event.clientX - box.left) / box.width - .5).toFixed(3));
  event.currentTarget.style.setProperty("--ga-race-my", ((event.clientY - box.top) / box.height - .5).toFixed(3));
}
function rest(event: PointerEvent<HTMLDivElement>) {
  event.currentTarget.style.removeProperty("--ga-race-mx");
  event.currentTarget.style.removeProperty("--ga-race-my");
}

/** El logo del juego, el de Steam sin su margen transparente; sin logo, el nombre. */
export function RaceLogo({ appId, name }: { appId?: number | null; name: string }) {
  const [logo, setLogo] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (appId) void trimmedLogo(`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/logo.png`)
      .then(found => { if (alive && found !== "none") setLogo(found.src); });
    return () => { alive = false; };
  }, [appId]);
  return logo ? <img src={logo} alt={name} draggable={false} onError={() => setLogo(null)} /> : <span>{name}</span>;
}

/** La descripción del juego: la de la tienda de Steam en el idioma de la aplicación y, si no llega, la de la ficha. */
export function useGameText(game: CatalogGame | null | undefined): string {
  const [found, setFound] = useState<{ id: number; text: string } | null>(null);
  const appId = game?.app_id;
  useEffect(() => {
    let alive = true;
    if (appId) void getSteamStoreMetadata(appId).then(raw => {
      const text = shortAbout({ short_description: typeof raw?.short_description === "string" ? raw.short_description : "" });
      if (alive && text) setFound({ id: appId, text });
    }).catch(() => { /* queda la de la ficha */ });
    return () => { alive = false; };
  }, [appId]);
  return found && found.id === appId ? found.text : game ? shortAbout(game) : "";
}

/** El texto de la franja abierta: el que escribió el jugador o el del juego. */
function RaceText({ game, own }: { game: CatalogGame; own?: string }) {
  const found = useGameText(own ? null : game);
  const extra = useGameExtra(game, hasGameMarks(own));
  const text = own !== undefined ? fillGameMarks(own, game, extra) : found;
  return text ? <p className="ga-race-text">{text}</p> : null;
}

/** La imagen de la barra; sin imagen apaisada (o si no carga) queda la tapa del juego. */
function RaceArt({ src, game }: { src?: string; game: CatalogGame }) {
  const [broken, setBroken] = useState(false);
  return src && !broken ? <img src={src} alt="" draggable={false} onError={() => setBroken(true)} /> : <SteamCover game={game} />;
}
