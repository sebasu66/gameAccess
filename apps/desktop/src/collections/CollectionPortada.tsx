import { useEffect, useState } from "react";
import { Info, LayoutTemplate, Play } from "lucide-react";
import { shortAbout } from "../BigPlayConfirm";
import { GaButton } from "../components/ga/Buttons";
import { GaSlantIndex, type GaSlantItem } from "../components/ga/SlantIndex";
import { useOwnPictures } from "../gameImages";
import { useI18n } from "../i18n";
import { getSteamStoreMetadata } from "../native";
import type { CatalogGame } from "../types";
import { APP_SCOPE, paletteFor, usePaletteLook } from "../navigation/paletteLook";
import { RaceLogo } from "./CollectionRace";
import { fillGameMarks } from "../adorn/gameMarks";
import CollectionGear from "./CollectionGear";
import { useCollectionPage } from "./collectionPageServices";
import { gameKey, openCollectionStudio, type Collection } from "./collections";
import { RACE_DEFAULT_BARS, raceLook, raceStripes, type RaceTone } from "./raceTemplate";
import "../game-access-hub.css";
import "./collection-portada.css";

/**
 * La distribución **«portada de franjas»** de una colección: la misma pieza que la pantalla de Game Access
 * (components/ga/SlantIndex.tsx), con una franja por juego. Las franjas, su imagen y su texto salen de la plantilla de
 * la colección (raceTemplate.ts) y se cambian en el mismo editor que las barras diagonales; lo que el juego ya sabe
 * —nombre, logo, descripción, imagen de Steam— se toma del juego real, y el botón Jugar abre siempre ese juego.
 */
/** El color de cada tono del sabor (flavor-terminal.css). */
const TINT: Record<RaceTone, string> = { rojo: "red", azul: "blue", ambar: "amber", grafito: "graphite", verde: "green", violeta: "violet" };
const steamHero = (appId: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`;

/** La descripción de cada juego: la de la tienda de Steam en el idioma de la aplicación y, mientras llega, la de la ficha. */
function useGameTexts(games: readonly CatalogGame[]): ReadonlyMap<number, string> {
  const [found, setFound] = useState<ReadonlyMap<number, string>>(new Map());
  const ids = games.map(game => game.app_id ?? 0).filter(Boolean).join(",");
  useEffect(() => {
    let alive = true;
    for (const game of games) {
      const appId = game.app_id;
      if (!appId) continue;
      void getSteamStoreMetadata(appId).then(raw => {
        const text = shortAbout({ short_description: typeof raw?.short_description === "string" ? raw.short_description : "" });
        if (alive && text) setFound(was => new Map(was).set(appId, text));
      }).catch(() => { /* queda la de la ficha */ });
    }
    return () => { alive = false; };
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  return found;
}

export default function CollectionPortada({ collection, games, preview }: {
  collection: Collection;
  games: readonly CatalogGame[];
  /** Dentro del editor: las franjas vacías también se ven y tocar una la elige. */
  preview?: { stripe: number; onStripe: (place: number) => void };
}) {
  const { t } = useI18n();
  const services = useCollectionPage();
  const template = collection.race;
  const setup = template?.setup ?? {};
  const stripes = raceStripes(template);
  const byKey = new Map(games.map(game => [gameKey(game), game]));
  const placed = stripes.some(key => key !== null);
  // Con franjas asignadas mandan ellas, en su orden; sin ninguna, los juegos de la colección como vienen.
  const slots: ReadonlyArray<CatalogGame | null> = preview ? stripes.map(key => (key === null ? null : byKey.get(key) ?? null))
    : placed ? stripes.map(key => (key === null ? undefined : byKey.get(key))).filter((game): game is CatalogGame => Boolean(game))
      : games.slice(0, template?.bars ?? RACE_DEFAULT_BARS);
  const real = slots.filter((game): game is CatalogGame => game !== null);
  const pictures = useOwnPictures(real.map(game => template?.games?.[gameKey(game)]?.art));
  const texts = useGameTexts(real);
  const palette = paletteFor(usePaletteLook(), APP_SCOPE);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { setOpen(null); }, [collection.id, slots.length]);

  if (!preview && !real.length) return <div className="ga-race-empty ga-stack">
    <p>{t(placed ? "colRaceEmptyStripes" : "colRaceEmpty")}</p>
    <div className="ga-actions"><GaButton variant="primary" icon={<LayoutTemplate size={18} aria-hidden="true" />} onClick={() => openCollectionStudio(collection.id, "stripes")}>{t("studioOpen")}</GaButton></div>
  </div>;

  const items: GaSlantItem[] = slots.map((game, index) => {
    if (!game) return { id: `empty-${index}`, title: t("studioStripeEmpty"), text: "", icon: String(index + 1), content: null };
    const look = raceLook(template, gameKey(game), index);
    const own = look.art ? pictures.get(look.art) || undefined : undefined;
    const text = look.text !== undefined ? fillGameMarks(look.text, game, { short: texts.get(game.app_id ?? 0) }) : texts.get(game.app_id ?? 0) ?? shortAbout(game);
    return {
      id: String(gameKey(game)), title: game.name, text,
      art: own ?? (game.app_id ? steamHero(game.app_id) : undefined),
      tint: `var(--ga-race-${TINT[look.tone]})`,
      icon: look.number,
      content: <>
        <h3 className="ga-portada-name"><RaceLogo key={game.id} appId={game.app_id} name={game.name} /></h3>
        {text ? <p>{text}</p> : null}
        {preview ? null : <div className="ga-actions">
          {services.owned(game) ? <GaButton variant="primary" icon={<Play size={18} aria-hidden="true" />} onClick={() => void services.play(game)}>{t("flipPlay")}</GaButton> : null}
          <GaButton icon={<Info size={18} aria-hidden="true" />} onClick={() => services.details(game)}>{t("infoMenu")}</GaButton>
        </div>}
      </>,
    };
  });

  return <div className="ga-portada ga-full-view">
    <GaSlantIndex items={items} paper={palette.highlight} open={preview ? null : open} onOpen={id => {
      if (preview) { const at = items.findIndex(item => item.id === id); if (at >= 0) preview.onStripe(at); return; }
      setOpen(id);
    }} intro={<>
      <h2 className="ga-hub-title">
        <span className="ga-hub-greet">{t("colPortadaKicker")}</span>
        <span className="ga-portada-title">{setup.title ?? collection.name}</span>
      </h2>
      <p className="ga-hub-lead">{t("colPortadaLead", { n: real.length })}</p>
    </>} />
    {preview ? null : <CollectionGear collection={collection} part="stripes" className="ga-col-gear-corner" />}
  </div>;
}
