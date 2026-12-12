import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { GaButton } from "../components/ga/Buttons";
import { GaSwitch } from "../components/ga/Switch";
import { useI18n, type TranslationKey } from "../i18n";
import type { CatalogGame } from "../types";
import CollectionLayoutPreview from "./CollectionLayoutPreview";
import CollectionMosaic from "./mosaic/CollectionMosaic";
import MosaicWizard from "./mosaic/MosaicWizard";
import {
  createCollection, deleteCollection, newMosaic, mosaicTitled, discardDrafts, finishCollection, gameKey, LAYOUT_RULES, layoutAllowsPanel, mosaicOf, OFFERED_LAYOUTS, openCollectionEditor,
  openCollectionStudio, setCollectionPanel, useCollections, type Collection, type CollectionLayout, type MosaicPart, type MosaicSettings,
} from "./collections";
import "./collection-create.css";

const LABEL: Record<CollectionLayout, TranslationKey> = {
  mosaico: "colLayoutMosaico", carreras: "colLayoutCarreras", portada: "colLayoutPortada", domo: "colLayoutDomo", arco: "colLayoutArco", fila: "colLayoutFila", mazos: "colLayoutMazos", estante: "colLayoutEstante", rocola: "colLayoutRocola",
};
const HINT: Record<CollectionLayout, TranslationKey> = {
  mosaico: "colLayoutMosaicoHint", carreras: "colLayoutCarrerasHint", portada: "colLayoutPortadaHint", domo: "colLayoutDomoHint", arco: "colLayoutArcoHint", fila: "colLayoutMosaicoHint", mazos: "colLayoutMosaicoHint", estante: "colLayoutEstanteHint", rocola: "colLayoutRocolaHint",
};

/**
 * **Nueva colección**, en dos pasos y en la página misma (Seba, 2026-12-05). De fondo, la página completa: no hay nada hasta
 * que se elige un diseño y entonces aparece como marcos de color, uno por parte (CollectionLayoutPreview.tsx). Abajo, la
 * bandeja: el paso 1 es el nombre y una fila de diseños (miniatura y título) con la descripción del elegido; el paso 2 es
 * recorrer cada parte con su engranaje (los ajustes se abren en el panel del costado, sin tapar la página) y crear.
 * Al pasar al paso 2 la colección existe como borrador: no se lista ni se abre hasta que se la termina, y si se sale sin
 * terminar se borra.
 */
export default function CollectionCreate({ games, onCreated }: { games: readonly CatalogGame[]; onCreated: (collection: Collection) => void }) {
  const { t } = useI18n();
  const collections = useCollections();
  const [name, setName] = useState("");
  const [layout, setLayout] = useState<CollectionLayout | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [mosaic, setMosaic] = useState<MosaicSettings>(() => newMosaic(t("colNewName"), t("colPropTitle")));
  const [wizPart, setWizPart] = useState<MosaicPart | null>(null);
  const draft = collections.find(item => item.id === draftId);
  const available = useMemo(() => new Set(games.map(gameKey)), [games]);
  const usable = draft ? draft.games.filter(key => draft.missing || available.has(key)).length : 0;
  const rules = layout ? LAYOUT_RULES[layout] : null;
  const leaving = useRef(true);

  // Lo que quedó a medio armar se descarta al entrar y al salir; nada del borrador sobrevive a la página.
  useEffect(() => {
    discardDrafts();
    return () => { if (leaving.current) { openCollectionStudio(null); openCollectionEditor(null); discardDrafts(); } };
  }, []);

  const start = () => {
    if (!layout) return;
    const made = createCollection(name.trim() || t("colNewName"), [], { layout, draft: true, mosaic: layout === "mosaico" ? mosaicTitled(mosaic, name.trim() || t("colNewName")) : undefined });
    setDraftId(made.id);
    openCollectionEditor(made.id);
  };
  const back = () => { if (draftId) deleteCollection(draftId); openCollectionStudio(null); openCollectionEditor(null); setDraftId(null); };
  const make = () => {
    if (!draft) return;
    leaving.current = false;
    openCollectionStudio(null);
    openCollectionEditor(null);
    finishCollection(draft.id, draft.name);
    onCreated({ ...draft, draft: undefined });
  };

  return <div className="ga-col-create" data-step={draft ? 2 : 1}>
    <div className="ga-col-create-stage">
      {layout === "mosaico"
        ? <CollectionMosaic blueprint id={draft?.id ?? ""} mosaic={draft ? mosaicOf(draft) : mosaic} active={draft ? wizPart : null}
            onToggle={draft ? undefined : (part, on) => setMosaic(was => ({ ...was, [part]: { ...was[part as "banner" | "left" | "right"], on } }))} />
        : layout ? <CollectionLayoutPreview layout={layout} panel={draft?.panel === true} onGear={draft ? part => openCollectionStudio(draft.id, part) : undefined} /> : null}
    </div>
    {draft && layout === "mosaico" ? <MosaicWizard id={draft.id} games={games} onPart={setWizPart} onSave={make} onBack={back} /> : <section className="ga-col-create-tray ga-stack" aria-labelledby="ga-col-create-title">
      {!draft ? <>
        <div className="ga-col-create-top">
          <header className="ga-col-create-head">
            <span className="ga-label">{t("colCreateStep", { n: 1 })}</span>
            <h2 id="ga-col-create-title" className="ga-heading">{t("colCreateTitle")}</h2>
          </header>
          <label className="ga-path-control ga-col-create-name">
            <span>{t("colWizNameLabel")}</span>
            <input type="text" value={name} maxLength={60} placeholder={t("colNewName")} onChange={event => setName(event.target.value)} />
          </label>
        </div>
        <ul className="ga-col-create-layouts" role="radiogroup" aria-label={t("colCreateLayout")}>
          {OFFERED_LAYOUTS.map(option => <li key={option}>
            <button type="button" role="radio" aria-checked={layout === option} className="ga-col-create-layout" onClick={() => setLayout(option)}>
              <span className="ga-col-create-thumb"><CollectionLayoutPreview layout={option} mini /></span>
              <b>{t(LABEL[option])}</b>
            </button>
          </li>)}
        </ul>
        <div className="ga-col-create-foot">
        <p className="ga-col-create-about" aria-live="polite">
          {layout && rules ? <><b>{t(LABEL[layout])}.</b> {t(HINT[layout])} <span className="ga-hint">{rules.min ? t("colCreateRange", { min: rules.min, max: rules.max }) : t("colJukeAll")} · {t("colCreateLayoutFixed")}</span></> : t("colCreatePickLayout")}
        </p>
        <GaButton variant="primary" icon={<ArrowRight size={16} aria-hidden="true" />} disabled={!games.length || !layout} onClick={start}>{t("colCreateNext")}</GaButton>
        </div>
      </> : <>
        <header className="ga-col-create-head">
          <span className="ga-label">{t("colCreateStep", { n: 2 })}</span>
          <h2 id="ga-col-create-title" className="ga-heading">{t("colCreateStep2")}</h2>
        </header>
        <p className="ga-col-create-about">{t("colCreateStep2Hint")}</p>
        {layout && layoutAllowsPanel(layout) ? <GaSwitch label={t("colCreatePanel")} checked={draft.panel === true} onChange={on => setCollectionPanel(draft.id, on)} /> : null}
        {rules ? <p className="ga-hint">{rules.min ? t("colPickLimit", { n: usable, min: rules.min, max: rules.max }) : t("colJukeAll")}</p> : null}
        <div className="ga-actions">
          <GaButton icon={<ArrowLeft size={16} aria-hidden="true" />} onClick={back}>{t("colCreateBack")}</GaButton>
          <GaButton variant="primary" icon={<Check size={16} aria-hidden="true" />} disabled={!rules || usable < rules.min} onClick={make}>{t("colCreateMake")}</GaButton>
        </div>
      </>}
    </section>}
  </div>;
}
