import { useState } from "react";
import { Save } from "lucide-react";
import type { Adorn } from "../../adorn/adorn";
import { GaButton } from "../../components/ga/Buttons";
import { Seg } from "../../components/ga/SettingControls";
import GaSheet from "../../components/ga/Sheet";
import { useI18n } from "../../i18n";
import type { CatalogGame } from "../../types";
import CollectionPortada from "../CollectionPortada";
import CollectionRace from "../CollectionRace";
import { COLLECTION_ART_MAX, gameKey, gamesOfCollection, saveCollectionDesign, type Collection } from "../collections";
import { RACE_DEFAULT_BARS, type RaceTemplate } from "../raceTemplate";
import { DEFAULT_TEMPLATE } from "../templates";
import BannerTab from "./BannerTab";
import StripesTab from "./StripesTab";
import ViewTab from "./ViewTab";
import "../collection-editor.css";
import "./collection-studio.css";

export interface Design { name: string; race: RaceTemplate; banner: Adorn }
type Tab = "stripes" | "banner" | "view";

/**
 * Cómo arranca el editor: lo que la colección ya tiene y, donde no tiene nada, el diseño de la plantilla (su género,
 * sus franjas y su banner), con los juegos que la colección ya muestra puestos en las franjas.
 */
function firstDesign(collection: Collection, games: readonly CatalogGame[]): Design {
  const template = DEFAULT_TEMPLATE;
  const saved = collection.race ?? {};
  const bars = saved.bars ?? template.race.bars ?? RACE_DEFAULT_BARS;
  const stripes = saved.stripes ?? gamesOfCollection(games, collection).slice(0, bars).map(gameKey);
  const banner = collection.adorn?.banner?.layers.length ? collection.adorn.banner : template.banner;
  return { name: collection.name, race: { ...saved, bars, stripes, genre: saved.genre ?? collection.genre ?? template.genre }, banner };
}

/**
 * El editor de una plantilla de colección: un diálogo con la vista a la izquierda, tal como va a quedar, y a la
 * derecha todo lo que se puede elegir, en tres partes (franjas, banner y ajustes). Se trabaja sobre un borrador y se
 * guarda con «Guardar».
 */
export default function CollectionStudio({ collection, games, onClose }: {
  collection: Collection;
  /** Los juegos que la colección puede mostrar: los instalados. */
  games: readonly CatalogGame[];
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [initial] = useState(() => firstDesign(collection, games));
  const [design, setDesign] = useState(initial);
  const [tab, setTab] = useState<Tab>("stripes");
  const [stripe, setStripe] = useState(0);
  const [layer, setLayer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const change = (next: Partial<Design>) => { setDesign(current => ({ ...current, ...next })); setError(""); setAsking(false); };

  const portada = collection.layout === "portada";
  const preview: Collection = { ...collection, name: design.name, layout: portada ? "portada" : "carreras", race: design.race, adorn: { ...collection.adorn, banner: design.banner } };
  const move = (id: string, x: number, y: number) =>
    change({ banner: { ...design.banner, layers: design.banner.layers.map(item => item.id === id ? { ...item, x, y } : item) } });
  const leave = () => { if (JSON.stringify(design) === JSON.stringify(initial)) onClose(); else setAsking(true); };
  const save = () => {
    if (saveCollectionDesign(collection.id, design)) onClose();
    else setError(t("colEditArtTooBig", { max: Math.round(COLLECTION_ART_MAX / 1000) }));
  };

  const actions = asking ? <>
    <span className="ga-status is-warn" role="alert">{t("studioDiscardAsk")}</span>
    <GaButton variant="danger" onClick={onClose}>{t("studioDiscard")}</GaButton>
    <GaButton variant="primary" onClick={() => setAsking(false)}>{t("studioKeep")}</GaButton>
  </> : <>
    {error ? <span className="ga-status is-error" role="alert">{error}</span> : null}
    <GaButton onClick={leave}>{t("noticeCancel")}</GaButton>
    <GaButton variant="primary" icon={<Save size={16} aria-hidden="true" />} onClick={save}>{t("studioSave")}</GaButton>
  </>;

  // Las teclas del editor no son de la biblioteca de atrás.
  return <div onKeyDown={event => event.stopPropagation()}>
    <GaSheet className="ga-studio-root" title={t("studioTitle", { name: design.name })} lead={t("studioLead")} onClose={leave} actions={actions}>
      <div className="ga-studio">
        <div className="ga-studio-stage">
          <div className="ga-studio-preview">
            {portada ? <CollectionPortada collection={preview} games={games} preview={{ stripe, onStripe: setStripe }} />
              : <CollectionRace collection={preview} games={games} preview={{
                stripe, onStripe: place => { setStripe(place); setTab("stripes"); },
                ...(tab === "banner" ? { layer, onLayer: setLayer, onMove: move } : {}),
              }} />}
          </div>
          <p className="ga-hint">{t(tab === "banner" ? "studioDragHint" : "studioStageHint")}</p>
        </div>
        <div className="ga-studio-side">
          {/* La portada no tiene banner ni ajustes de las barras: solo las franjas. */}
          {portada ? null : <Seg<Tab> label={t("studioParts")} value={tab} onChange={setTab}
            options={[["stripes", t("studioTabStripes")], ["banner", t("studioTabBanner")], ["view", t("studioTabView")]]} />}
          {/* Cada parte arranca desde arriba. */}
          <div key={tab} className="ga-studio-controls ga-stack">
            {tab === "stripes" || portada ? <StripesTab race={design.race} games={games} stripe={stripe} onStripe={setStripe} onRace={race => change({ race })} />
              : tab === "banner" ? <BannerTab design={design} selected={layer} onSelect={setLayer} onChange={change} />
                : <ViewTab design={design} onChange={change} />}
          </div>
        </div>
      </div>
    </GaSheet>
  </div>;
}
