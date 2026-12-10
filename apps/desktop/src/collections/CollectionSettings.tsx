import { useEffect, useMemo, useRef, useState } from "react";
import { Image as ImageIcon, Trash2 } from "lucide-react";
import { editAdorn } from "../adorn/adorn";
import { adornKey } from "../adorn/CollectionAdorn";
import AppDialog from "../AppDialog";
import { GaButton } from "../components/ga/Buttons";
import { GaChoice } from "../components/ga/Choice";
import GaSheet from "../components/ga/Sheet";
import { GaSwitch } from "../components/ga/Switch";
import { useI18n } from "../i18n";
import { selectNavigationSection } from "../navigation/navigationSelection";
import { withPageTransition } from "../navigation/pageTransition";
import type { CatalogGame } from "../types";
import CollectionPicker from "./CollectionGamePicker";
import { PART_LABEL } from "./CollectionGear";
import JukeboxSettings from "./jukebox/JukeboxSettings";
import CollectionInspector, { GEAR_NODE } from "./inspector/CollectionInspector";
import PiecesInspector from "./inspector/PiecesInspector";
import { CHARACTERS, DEFAULT_CHARACTER } from "./characters";
import {
  COLLECTION_ART_MAX, DEFAULT_GRID, deleteCollection, GRID_ARTS, GRID_ORDERS, GRID_SIZES, setCollectionGrid, gameKey, LAYOUT_RULES, openCollectionEditor, openCollectionStudio, renameCollection, setCollectionArt,
  setCollectionCharacter, setCollectionGames, setCollectionHome, setCollectionPanel, layoutAllowsPanel, hasPieces, type Collection, type CollectionPart,
} from "./collections";
import "./collection-editor.css";

/**
 * Los ajustes de los componentes que no son de las barras (Seba, 2026-12-05): **general** (nombre, página de inicio,
 * borrar), **juegos** (solo los que se pueden jugar, entre el mínimo y el máximo del layout) y **panel del costado**.
 * Las colecciones de una pieza por juego usan el inspector (inspector/PiecesInspector.tsx).
 */
export default function CollectionSettings(props: { collection: Collection; part: CollectionPart; games: readonly CatalogGame[] }) {
  // Las de una pieza por juego, en el inspector con el árbol de sus juegos.
  if (hasPieces(props.collection.layout)) return <PiecesInspector {...props} />;
  // El mosaico con partes se edita en el inspector: una ventana flotante con el árbol de la página.
  if (props.collection.mosaic) return <MosaicInspector collection={props.collection} part={props.part} games={props.games} />;
  return <PlainSettings {...props} part={props.part as PlainPart} />;
}

function MosaicInspector({ collection, part, games }: { collection: Collection; part: string; games: readonly CatalogGame[] }) {
  const [node, setNode] = useState<string>(GEAR_NODE[part] ?? "root");
  return <CollectionInspector id={collection.id} games={games} node={node} onNode={setNode} onClose={() => openCollectionStudio(null)} />;
}

type PlainPart = Exclude<CollectionPart, "banner" | "stripes" | "view">;

function PlainSettings({ collection, part, games }: { collection: Collection; part: PlainPart; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const close = () => openCollectionStudio(null);
  const rules = LAYOUT_RULES[collection.layout];
  const available = useMemo(() => new Set(games.map(gameKey)), [games]);
  const [picked, setPicked] = useState<number[]>(() => collection.games.filter(key => available.has(key)));
  // Los guardados que ya pasaron por la selección. Los que no tenés pueden llegar después (missingGames.ts): entonces se suman.
  const offered = useRef(new Set(picked));
  useEffect(() => {
    const fresh = collection.games.filter(key => available.has(key) && !offered.current.has(key));
    if (!fresh.length) return;
    fresh.forEach(key => offered.current.add(key));
    setPicked(was => [...new Set([...was, ...fresh])]);
  }, [collection.games, available]);
  // Lo guardado de un juego que ya no se puede jugar se oculta, no se borra: queda como estaba al guardar.
  const hidden = useMemo(() => collection.games.filter(key => !available.has(key)), [collection.games, available]);
  const [name, setName] = useState(collection.name);
  const [asking, setAsking] = useState(false);
  const [tooBig, setTooBig] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const saveGames = () => { setCollectionGames(collection.id, [...new Set([...picked, ...collection.games.filter(key => !offered.current.has(key))])]); close(); };
  const pickArt = (chosen: File | undefined) => {
    if (!chosen) return;
    const reader = new FileReader();
    reader.onload = () => { if (!setCollectionArt(collection.id, String(reader.result))) setTooBig(true); };
    reader.readAsDataURL(chosen);
  };
  // Back to Play › Grid, chosen in the menu too: the page that was open no longer exists.
  const remove = () => { withPageTransition(() => { selectNavigationSection("play", "all"); deleteCollection(collection.id); }); openCollectionEditor(null); close(); };

  const grid = collection.grid ?? DEFAULT_GRID;
  const actions = part === "games"
    ? <><GaButton onClick={close}>{t("editCancel")}</GaButton><GaButton variant="primary" disabled={picked.length < rules.min} onClick={saveGames}>{t("editSave")}</GaButton></>
    : <GaButton variant="primary" onClick={close}>{t("colSettingsDone")}</GaButton>;

  return <>
    <GaSheet docked noClose={part === "games"} className="ga-col-settings" title={t(PART_LABEL[part])} lead={part === "general" ? collection.name : undefined} onClose={close} actions={actions}>
      {part === "general" ? <div className="ga-stack">
        <label className="ga-path-control">
          <span>{t("colWizNameLabel")}</span>
          <input type="text" value={name} maxLength={60} onChange={event => { setName(event.target.value); if (event.target.value.trim()) renameCollection(collection.id, event.target.value); }} />
        </label>
        <GaSwitch label={t("colHome")} checked={collection.home === true} onChange={on => setCollectionHome(collection.id, on)} />
        <p className="ga-hint">{t("colHomeHint")}</p>
        {collection.layout === "rocola" ? <JukeboxSettings /> : null}
        {hidden.length ? <p className="ga-status is-warn">{t("colGamesHidden", { n: hidden.length })}</p> : null}
        {layoutAllowsPanel(collection.layout) ? <GaSwitch label={t("colCreatePanel")} checked={collection.panel === true} onChange={on => setCollectionPanel(collection.id, on)} /> : null}
        <div className="ga-actions">
          <GaButton variant="danger" icon={<Trash2 size={15} aria-hidden="true" />} onClick={() => setAsking(true)}>{t("colWizDelete")}</GaButton>
        </div>
      </div> : null}

      {part === "games" ? <CollectionPicker collectionId={collection.id} games={games} selected={picked} onChange={setPicked} min={rules.min} max={rules.max} /> : null}

      {part === "grid" ? <>
        <GaChoice label={t("colGridOrder")} value={grid.order} onChange={order => setCollectionGrid(collection.id, { ...grid, order })}
          options={GRID_ORDERS.map(value => ({ value, label: t(value === "added" ? "colGridOrderAdded" : value === "az" ? "colGridOrderAz" : "colGridOrderZa") }))} />
        {collection.layout === "mosaico" ? <GaChoice label={t("colGridSize")} value={grid.size} onChange={size => setCollectionGrid(collection.id, { ...grid, size })}
          options={GRID_SIZES.map(value => ({ value, label: t(value === "s" ? "colGridSizeS" : value === "m" ? "colGridSizeM" : "colGridSizeL") }))} /> : null}
        {collection.layout === "domo" ? <GaChoice label={t("colGridArt")} value={grid.art} onChange={art => setCollectionGrid(collection.id, { ...grid, art })}
          options={GRID_ARTS.map(value => ({ value, label: t(value === "cover" ? "colGridArtCover" : "colGridArtWide") }))} /> : null}
        <div className="ga-actions"><GaButton onClick={() => openCollectionStudio(collection.id, "games")}>{t("colGearGames")}</GaButton></div>
      </> : null}

      {part === "panel" ? <div className="ga-stack">
        <div className="ga-col-edit-group">
          <span className="ga-col-edit-head">{t("colEditCharacter")}</span>
          <ul className="ga-col-edit-faces">
            {CHARACTERS.map(face => <li key={face.id}>
              <button type="button" className="ga-col-edit-face" title={face.name} aria-label={face.name}
                aria-pressed={!collection.art && (collection.character ?? DEFAULT_CHARACTER) === face.id}
                onClick={() => setCollectionCharacter(collection.id, face.id)}>
                <img src={face.src} alt="" draggable={false} />
              </button>
            </li>)}
          </ul>
        </div>
        <div className="ga-col-edit-group">
          <span className="ga-col-edit-head">{t("colEditArt")}</span>
          {collection.art ? <img className="ga-col-edit-art" src={collection.art} alt="" draggable={false} /> : null}
          <input ref={file} className="ga-visually-hidden" type="file" accept="image/*" tabIndex={-1}
            onChange={event => { pickArt(event.target.files?.[0]); event.target.value = ""; }} />
          <div className="ga-col-edit-choices">
            <button type="button" className="ga-col-edit-choice" onClick={() => file.current?.click()}>
              <ImageIcon size={14} aria-hidden="true" />{t(collection.art ? "colEditArtChange" : "colEditArtPick")}
            </button>
            {collection.art ? <button type="button" className="ga-col-edit-choice" onClick={() => setCollectionArt(collection.id, undefined)}>{t("colEditArtClear")}</button> : null}
            <button type="button" className="ga-col-edit-choice" onClick={() => { close(); editAdorn({ key: adornKey(collection, "side"), layer: null }); }}>{t("adornSideTitle")}</button>
          </div>
        </div>
      </div> : null}
    </GaSheet>

    {asking ? <AppDialog tone="warning" title={t("colWizDelete")} message={t("colWizDeleteAsk", { name: collection.name })}
      confirmLabel={t("colWizDelete")} cancelLabel={t("noticeCancel")} onConfirm={remove} onClose={() => setAsking(false)} /> : null}
    {tooBig ? <AppDialog tone="warning" title={t("colEditArt")} message={t("colEditArtTooBig", { max: Math.round(COLLECTION_ART_MAX / 1000) })} onClose={() => setTooBig(false)} /> : null}
  </>;
}
