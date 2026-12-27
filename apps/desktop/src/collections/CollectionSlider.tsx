import { useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode, type SyntheticEvent } from "react";
import { ChevronLeft, ChevronRight, Info, Play } from "lucide-react";
import { GaButton, GaIconButton } from "../components/ga/Buttons";
import { GameThumb, GameWideArt } from "../GameArt";
import { useI18n } from "../i18n";
import SteamCover from "../SteamCover";
import type { CatalogGame } from "../types";
import { RaceLogo, useGameText } from "./CollectionRace";
import { useCollectionPage } from "./collectionPageServices";
import { gameKey, type Collection } from "./collections";
import { paletteOf, calm, type Rgb } from "../motion/palette";
import { fitOf, SLIDER_DEFAULTS, SLIDER_PARTS, SLIDER_PLACES, type SliderPartName, type SliderPlace, type SliderSettings } from "./slider";
import "./collection-slider.css";

/**
 * The games of a mosaic collection as a **slider** (collections/slider.ts): big pictures side by side, the touched one opens
 * to show the logo, the description and the buttons. Diagonal and vertical bars lean sideways, horizontal ones are stacked.
 * Each game's picture is the wide one or the cover, as the collection says; a cover set for this collection wins (collectionCovers.tsx).
 */
export default function CollectionSlider({ collection, games }: { collection: Collection; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const services = useCollectionPage();
  const grid = collection.mosaic!.grid;
  const view = grid.view === "vertical" || grid.view === "horizontal" ? grid.view : "diagonal";
  const look: SliderSettings = grid.slider ?? SLIDER_DEFAULTS[view];
  const page = Math.max(1, look.count);
  const [start, setStart] = useState(0);
  const [chosen, setChosen] = useState(0);
  useEffect(() => { setStart(0); setChosen(Math.min(2, Math.max(0, games.length - 1))); }, [games.length, page, collection.id]);
  const active = Math.min(chosen, Math.max(0, games.length - 1));
  const palette = useGamePalette(look.back.kind === "game" ? games[active] : undefined);
  const shown = games.slice(start, start + page);
  const move = (step: number) => {
    const next = Math.max(0, Math.min(Math.floor((games.length - 1) / page) * page, start + step * page));
    setStart(next); setChosen(Math.min(next + 2, games.length - 1));
  };
  if (!games.length) return <div className="ga-slider-empty ga-stack"><p>{t("colSliderEmpty")}</p></div>;

  const vars = {
    "--ga-slider-angle": `${-look.slant}deg`, "--ga-slider-tilt": `${Math.abs(look.slant)}deg`, "--ga-slider-gap": `${look.gap}cqmin`,
    "--ga-slider-grow": look.transition === "fade" ? 1 : look.open, "--ga-slider-height": look.back.kind === "reflect" ? look.height * REFLECT_ROOM : look.height,
    "--ga-slider-reflect": look.back.strength, "--ga-slider-back-a": look.back.color, "--ga-slider-back-b": look.back.color2, "--ga-slider-back-angle": `${look.back.angle}deg`,
    ...(palette ? { "--ga-slider-back-a": rgb(palette[0]), "--ga-slider-back-b": rgb(palette[1] ?? palette[0]) } : {}),
  } as CSSProperties;
  const info = (game: CatalogGame): Record<SliderPlace, ReactNode[]> => {
    const pieces: Record<SliderPartName, ReactNode> = {
      logo: <h3 key="logo" className="ga-slider-name"><RaceLogo key={game.id} appId={game.app_id} name={game.name} /></h3>,
      icon: <span key="icon" className="ga-slider-icon"><GameThumb appId={game.app_id} image={game.capsule_image ?? game.header_image} /></span>,
      text: <SliderText key={`text-${gameKey(game)}`} game={game} />,
      buttons: <div key="buttons" className="ga-actions">
        {services.owned(game) ? <GaButton variant="primary" icon={<Play size={18} aria-hidden="true" />} onClick={() => void services.play(game)}>{t("flipPlay")}</GaButton> : null}
        <GaButton icon={<Info size={18} aria-hidden="true" />} onClick={() => services.details(game)}>{t("infoMenu")}</GaButton>
      </div>,
    };
    const zones: Record<SliderPlace, ReactNode[]> = { top: [], center: [], bottom: [] };
    for (const name of SLIDER_PARTS) if (look[name].show) zones[look[name].at].push(pieces[name]);
    return zones;
  };
  return <div className="ga-slider ga-full-view" data-view={view} data-transition={look.transition} data-back={look.back.kind} data-texture={look.back.texture} data-parallax={look.parallax ? undefined : "off"} style={vars}>
    {look.back.kind !== "none" ? <div className="ga-slider-back" aria-hidden="true" /> : null}
    <div className="ga-slider-board">
      {shown.map((game, slot) => {
        const index = start + slot;
        const on = index === active;
        const fit = fitOf(look, game.app_id ?? undefined, on ? "open" : "closed");
        const zones = on ? info(game) : null;
        return <div key={game.id} className="ga-slider-slice" data-on={on || undefined} data-tone={["rojo", "azul", "ambar", "grafito", "verde", "violeta"][index % 6]}
          data-zoomout={fit.scale < 1 || undefined}
          style={{ "--ga-fit-x": `${fit.x}%`, "--ga-fit-y": `${fit.y}%`, "--ga-fit-s": fit.scale, "--ga-fit-xn": fit.x / 100, "--ga-fit-yn": fit.y / 100, "--ga-fit-a": look.art === "cover" ? COVER_ASPECT : WIDE_ASPECT } as CSSProperties}
          onPointerMove={look.parallax ? follow : undefined} onPointerLeave={rest}>
          <button type="button" className="ga-slider-game" aria-pressed={on} aria-label={game.name} onClick={() => setChosen(index)}>
            <span className="ga-slider-art" onLoadCapture={keepAspect}>{look.art === "cover" ? <SteamCover game={game} /> : <GameWideArt game={game} lazy={false} />}</span>
            <span className="ga-slider-shade" />
            {look.labels && !on ? <span className="ga-slider-tag"><span className="ga-slider-number">{index + 1}</span><span className="ga-slider-label">{game.name}</span></span> : null}
          </button>
          {zones && SLIDER_PLACES.some(place => zones[place].length) ? <div className="ga-slider-info">
            {SLIDER_PLACES.map(place => <div key={place} className="ga-slider-zone" data-at={place}>{zones[place]}</div>)}
          </div> : null}
        </div>;
      })}
    </div>
    {games.length > page ? <div className="ga-slider-tools">
      <span className="ga-slider-count">{t("colRaceCount", { from: start + 1, to: Math.min(start + page, games.length), total: games.length })}</span>
      <GaIconButton icon={<ChevronLeft size={18} />} label={t("colRacePrev")} disabled={start === 0} onClick={() => move(-1)} />
      <GaIconButton icon={<ChevronRight size={18} />} label={t("colRaceNext")} disabled={start + page >= games.length} onClick={() => move(1)} />
    </div> : null}
  </div>;
}

/** The room the reflection needs under the bars, as a share of the height. */
const REFLECT_ROOM = 0.78;
const rgb = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`;

/** The calm colours of the open game's cover, for a background that follows the chosen game; undefined until they are read (the two colours of the design show meanwhile). */
function useGamePalette(game: CatalogGame | undefined): Rgb[] | undefined {
  const [found, setFound] = useState<{ id: number; colors: Rgb[] } | null>(null);
  const appId = game?.app_id ?? undefined;
  useEffect(() => {
    let alive = true;
    if (appId) void paletteOf(`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`)
      .then(colors => { if (alive && colors.length) setFound({ id: appId, colors: colors.map(color => calm(color, 120)) }); });
    return () => { alive = false; };
  }, [appId]);
  return found && found.id === appId ? found.colors : undefined;
}

function SliderText({ game }: { game: CatalogGame }) {
  const text = useGameText(game);
  return text ? <p className="ga-slider-text">{text}</p> : null;
}

/** Where the pointer is inside the bar, from -0.5 to 0.5: the stylesheet drifts the picture a little. */
/** Until the picture loads its proportions are the usual ones of each kind (width / height). */
const COVER_ASPECT = 2 / 3;
const WIDE_ASPECT = 460 / 215;
/** Once loaded the picture says its own proportions, which the zoomed-out fit needs to know how big it is when it fills the bar. */
function keepAspect(event: SyntheticEvent<HTMLSpanElement>) {
  const img = event.target;
  if (img instanceof HTMLImageElement && img.naturalWidth > 0 && img.naturalHeight > 0) event.currentTarget.style.setProperty("--ga-fit-a", String(img.naturalWidth / img.naturalHeight));
}

function follow(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse") return;
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--ga-slider-mx", ((event.clientX - box.left) / box.width - .5).toFixed(3));
  event.currentTarget.style.setProperty("--ga-slider-my", ((event.clientY - box.top) / box.height - .5).toFixed(3));
}
function rest(event: PointerEvent<HTMLDivElement>) {
  event.currentTarget.style.removeProperty("--ga-slider-mx");
  event.currentTarget.style.removeProperty("--ga-slider-my");
}
