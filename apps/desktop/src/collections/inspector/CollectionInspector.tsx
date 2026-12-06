import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Copy, Folder, Image as ImageIcon, LayoutGrid, PanelLeft, PanelRight, PanelTop, Trash2 } from "lucide-react";
import { editAdorn, newLayer, useAdornEditing, type AdornKind, type AdornLayer } from "../../adorn/adorn";
import { KIND, LayerGroups, layerIcon, layerName } from "../../adorn/AdornLayers";
import AddChildMenu from "./AddChildMenu";
import DesignFile from "./DesignFile";
import { usePicturePicker } from "../../adorn/PictureField";
import AppDialog from "../../AppDialog";
import { GaButton } from "../../components/ga/Buttons";
import GaFloat from "../../components/ga/FloatPanel";
import { GaPropColor, GaPropGroup, GaPropRow, GaPropSelect, GaPropSlider, GaPropTool, GaPropToggle } from "../../components/ga/Props";
import GaTree, { type GaTreeNode } from "../../components/ga/Tree";
import { useI18n, type TranslationKey } from "../../i18n";
import { selectNavigationSection } from "../../navigation/navigationSelection";
import { withPageTransition } from "../../navigation/pageTransition";
import type { CatalogGame } from "../../types";
import CollectionPicker from "../CollectionGamePicker";
import { PART_LABEL } from "../CollectionGear";
import { BackgroundFields } from "../parts/PartBackground";
import { frameKey } from "../parts/FrameView";
import SliderFields from "./SliderFields";
import { GRID_VIEWS, readSlider } from "../slider";
import IntroEditor from "./IntroEditor";
import CollectionCovers from "./CollectionCovers";
import { FADE_EDGES, FRAME_SIZE, type Frame } from "../parts/frame";
import { partSpot } from "../mosaic/partSpot";
import {
  COLLECTION_ART_MAX, DEFAULT_GRID, GRID_ORDERS, GRID_SIZES, LAYOUT_RULES, deleteCollection, gameKey, mosaicOf, openCollectionEditor, openCollectionStudio,
  renameCollection, setCollectionGames, setCollectionGrid, setCollectionHome, setCollectionMosaic, setMosaicFrame, useCollections, type Collection, type MosaicPart,
} from "../collections";
import "../../components/ga/inspector.css";

type FramePart = Exclude<MosaicPart, "grid">;
const FRAMES: readonly FramePart[] = ["banner", "left", "right"];
const FRAME_LABEL = { banner: PART_LABEL.mbanner, left: PART_LABEL.mleft, right: PART_LABEL.mright } as const;
const FRAME_ICON = { banner: <PanelTop size={14} aria-hidden="true" />, left: <PanelLeft size={14} aria-hidden="true" />, right: <PanelRight size={14} aria-hidden="true" /> } as const;

/** Un nodo del árbol: `root`, un marco, la grilla, o un elemento de un marco (`banner/ab12`). */
export type InspectorNode = string;
export const nodePart = (node: InspectorNode): MosaicPart | undefined => {
  const head = node.split("/")[0];
  return head === "banner" || head === "left" || head === "right" || head === "grid" ? head : undefined;
};
/** El nodo que abre cada engranaje de la página. */
export const GEAR_NODE: Record<string, InspectorNode> = { mbanner: "banner", mleft: "left", mright: "right", grid: "grid", games: "grid", general: "root" };

/**
 * El **inspector** de una colección (Seba, 2026-12-05): una ventana flotante, clara y de herramienta, con el árbol de
 * partes de la página arriba —la colección, sus marcos y lo que lleva cada uno— y debajo las propiedades de lo que se eligió.
 * Elegir un elemento en la página o en el árbol es lo mismo. En el asistente de creación lleva además sus pasos (`wizard`).
 */
export default function CollectionInspector({ id, games, node, onNode, wizard, onClose }: {
  id: string; games: readonly CatalogGame[]; node: InspectorNode; onNode: (node: InspectorNode) => void;
  wizard?: { lead: ReactNode; foot: ReactNode }; onClose: () => void;
}) {
  const { t } = useI18n();
  const collection = useCollections().find(item => item.id === id);
  const editing = useAdornEditing();
  const [error, setError] = useState("");
  const tooBig = () => setError(t("colEditArtTooBig", { max: Math.round(COLLECTION_ART_MAX / 1000) }));
  const [asking, setAsking] = useState(false);
  const [spot] = useState(() => partSpot(nodePart(node) ?? "grid", 340));
  const part = nodePart(node);

  // La página y el árbol eligen lo mismo: tocar un elemento en la página lo marca acá, y elegirlo acá lo marca allá.
  useEffect(() => {
    if (editing?.layer && editing.key.startsWith(`${id}:`)) {
      const framePart = editing.key.slice(id.length + 1);
      if (FRAMES.includes(framePart as FramePart)) onNode(`${framePart}/${editing.layer}`);
    }
  }, [editing?.key, editing?.layer]);
  useEffect(() => {
    const [head, layer] = node.split("/");
    editAdorn(FRAMES.includes(head as FramePart) ? { key: frameKey(id, head), layer: layer ?? null } : null);
  }, [node]);
  useEffect(() => () => editAdorn(null), []);

  const mosaic = collection ? mosaicOf(collection) : undefined;
  const frame = part && part !== "grid" && mosaic ? mosaic[part] : undefined;
  const gridPicture = usePicturePicker(art => { if (collection && !setCollectionMosaic(id, { ...mosaicOf(collection), grid: { ...mosaicOf(collection).grid, art } })) tooBig(); });
  if (!collection || !mosaic) return null;

  const saveFrame = (which: FramePart, next: Frame) => { if (setMosaicFrame(id, which, next)) setError(""); else tooBig(); };
  /** Agrega un hijo nuevo a un marco y lo elige, para editarlo enseguida. */
  const addChild = (which: FramePart, kind: AdornKind) => {
    // A new child doesn't land exactly on top of the others: each one is a little lower than the last.
    const shift = Math.min(mosaic[which].adorn.layers.length, 6) * 8;
    const place = { x: 50, y: Math.min(50 + shift, 90) };
    const made = newLayer(kind, kind === "text" ? { ...place, text: t("adornNewText"), depth: 70 } : kind === "smoke" ? { depth: 60, y: 80 } : kind === "icon" ? { ...place, depth: 70 } : { depth: 40 });
    saveFrame(which, { ...mosaic[which], adorn: { ...mosaic[which].adorn, layers: [...mosaic[which].adorn.layers, made] } });
    onNode(`${which}/${made.id}`);
  };
  const duplicate = (which: FramePart, source: AdornLayer) => {
    const made = { ...source, id: newLayer(source.kind).id, x: source.x + 4 };
    saveFrame(which, { ...mosaic[which], adorn: { ...mosaic[which].adorn, layers: [...mosaic[which].adorn.layers, made] } });
    onNode(`${which}/${made.id}`);
  };
  /** Soltar un hijo en un marco (el mismo u otro) en el lugar `index`: el orden de arriba abajo es de adelante hacia atrás. */
  const moveChild = (moved: string, parentId: string | null, index: number) => {
    const [from, leaf] = moved.split("/");
    if (!leaf || !FRAMES.includes(from as FramePart) || !parentId || !FRAMES.includes(parentId as FramePart)) return;
    const source = from as FramePart, target = parentId as FramePart;
    const item = mosaic[source].adorn.layers.find(entry => entry.id === leaf);
    if (!item) return;
    const rest = mosaic[target].adorn.layers.filter(entry => entry.id !== leaf).sort((a, b) => b.depth - a.depth);
    rest.splice(Math.min(index, rest.length), 0, item);
    const spread = rest.map((entry, position) => ({ ...entry, depth: rest.length > 1 ? Math.round((90 - position * (80 / (rest.length - 1))) * 10) / 10 : 70 }));
    if (source !== target) saveFrame(source, { ...mosaic[source], adorn: { ...mosaic[source].adorn, layers: mosaic[source].adorn.layers.filter(entry => entry.id !== leaf) } });
    saveFrame(target, { ...mosaic[target], adorn: { ...mosaic[target].adorn, layers: spread } });
    onNode(`${target}/${leaf}`);
  };
  const layerId = node.includes("/") ? node.split("/")[1] : undefined;
  const layer = frame && layerId ? frame.adorn.layers.find(item => item.id === layerId) : undefined;
  const changeLayer = (extra: Partial<AdornLayer>) => frame && part && part !== "grid" && layerId
    && saveFrame(part, { ...frame, adorn: { ...frame.adorn, layers: frame.adorn.layers.map(item => item.id === layerId ? { ...item, ...extra } : item) } });

  const tree: GaTreeNode[] = [{
    id: "root", label: collection.name, icon: <Folder size={14} aria-hidden="true" />,
    children: [
      ...FRAMES.map(which => ({
        id: which, label: t(FRAME_LABEL[which]), icon: FRAME_ICON[which], visible: mosaic[which].on, accepts: true,
        actions: <AddChildMenu compact target={t(FRAME_LABEL[which])} onPick={kind => addChild(which, kind)} />,
        children: mosaic[which].adorn.layers.slice().sort((a, b) => b.depth - a.depth).map(item => ({ id: `${which}/${item.id}`, label: layerName(item, t), icon: layerIcon(item.kind), visible: !item.hidden, movable: true })),
      })),
      { id: "grid", label: t("colWidgetGrid"), icon: <LayoutGrid size={14} aria-hidden="true" /> },
    ],
  }];
  const toggle = (target: string, visible: boolean) => {
    const [head, leaf] = target.split("/");
    if (!FRAMES.includes(head as FramePart)) return;
    const which = head as FramePart;
    if (!leaf) { saveFrame(which, { ...mosaic[which], on: visible }); return; }
    saveFrame(which, { ...mosaic[which], adorn: { ...mosaic[which].adorn, layers: mosaic[which].adorn.layers.map(item => item.id === leaf ? { ...item, hidden: !visible } : item) } });
  };

  const rules = LAYOUT_RULES.mosaico;
  const available = new Set(games.map(gameKey));
  const hidden = collection.games.filter(key => !available.has(key));
  const picked = collection.games.filter(key => available.has(key));
  const grid = collection.grid ?? DEFAULT_GRID;
  const saveMosaic = (next: typeof mosaic) => { if (!setCollectionMosaic(id, next)) tooBig(); };
  const title = node === "root" ? collection.name : node === "grid" ? t("colWidgetGrid") : layer ? layerName(layer, t) : part && part !== "grid" ? t(FRAME_LABEL[part]) : "";
  const icon = node === "root" ? <Folder size={14} aria-hidden="true" /> : node === "grid" ? <LayoutGrid size={14} aria-hidden="true" /> : layer ? layerIcon(layer.kind) : part && part !== "grid" ? FRAME_ICON[part] : null;
  const kindLabel = layer ? t(KIND[layer.kind]) : "";

  // Back to Play › Grid, chosen in the menu too: the page that was open no longer exists.
  const remove = () => { withPageTransition(() => { selectNavigationSection("play", "all"); deleteCollection(id); }); openCollectionEditor(null); openCollectionStudio(null); onClose(); };

  return <>
    <GaFloat id="col-inspector" variant="inspector" place={spot} title={t("colInspector")} lead={wizard?.lead} foot={wizard?.foot} onClose={onClose}>
      {gridPicture.input}
      <div className="ga-insp-tree">
        <GaTree nodes={tree} selected={node} onSelect={onNode} onToggle={toggle} onMove={moveChild} label={t("colInspectorTree")} showLabel={t("adornShown")} hideLabel={t("adornHidden")} />
      </div>
      <div className="ga-insp-tools" role="toolbar" aria-label={t("colInspectorChildren")}>
        <span className="ga-insp-children">{part && part !== "grid" ? t("colInspectorChildrenOf", { part: t(FRAME_LABEL[part]) }) : t("colInspectorChildrenNone")}</span>
        {part && part !== "grid" ? <AddChildMenu target={t(FRAME_LABEL[part])} onPick={kind => addChild(part, kind)} /> : null}
        {layer && part && part !== "grid" ? <>
          <GaPropTool icon={<Copy size={14} aria-hidden="true" />} label={t("adornCopy")} onClick={() => duplicate(part, layer)} />
          <GaPropTool icon={<Trash2 size={14} aria-hidden="true" />} label={t("adornRemove")} onClick={() => { saveFrame(part, { ...mosaic[part], adorn: { ...mosaic[part].adorn, layers: mosaic[part].adorn.layers.filter(item => item.id !== layer.id) } }); onNode(part); }} />
        </> : null}
      </div>

      <div className="ga-insp-props">
        {error ? <p className="ga-status is-error ga-insp-error" role="alert">{error}</p> : null}
        <div className="ga-insp-title">{icon}<span>{title}</span>{layer ? <small className="ga-hint">{kindLabel}</small> : null}</div>

        {node === "root" ? <div className="ga-insp-section">
          <GaPropRow label={t("colWizNameLabel")}>
            <input type="text" value={collection.name} maxLength={60} onChange={event => { if (event.target.value.trim()) renameCollection(id, event.target.value); }} />
          </GaPropRow>
          <GaPropToggle label={t("colHome")} checked={collection.home === true} onChange={on => setCollectionHome(id, on)} />
          <p className="ga-hint">{t("colHomeHint")}</p>
          {hidden.length ? <p className="ga-status is-warn">{t("colGamesHidden", { n: hidden.length })}</p> : null}
          <DesignFile id={id} />
          <CollectionCovers collection={collection} games={games} />
          {mosaic ? <IntroEditor mosaic={mosaic} onChange={saveMosaic} /> : null}
          {!wizard ? <GaButton variant="danger" icon={<Trash2 size={14} aria-hidden="true" />} onClick={() => setAsking(true)}>{t("colWizDelete")}</GaButton> : null}
        </div> : null}

        {frame && part && part !== "grid" && !layer ? <>
          <GaPropGroup title={t("colFrameGroup")}>
            <GaPropToggle label={t("colMosaicOn")} checked={frame.on} onChange={on => saveFrame(part, { ...frame, on })} />
            <GaPropSlider label={t(part === "banner" ? "colFrameHeight" : "colFrameWidth")} min={FRAME_SIZE[part === "banner" ? "banner" : "side"].min} max={FRAME_SIZE[part === "banner" ? "banner" : "side"].max} step={1}
              value={frame.size} onChange={size => saveFrame(part, { ...frame, size })} />
            {part !== "banner" ? <GaPropToggle label={t("colFrameBleed")} checked={frame.bleed === true} onChange={bleed => saveFrame(part, { ...frame, bleed })} /> : null}
            <GaPropSelect label={t("colFrameFadeEdge")} value={frame.fadeEdge ?? (part === "banner" ? "bottom" : part === "right" ? "left" : "right")} onChange={fadeEdge => saveFrame(part, { ...frame, fadeEdge })}
              options={FADE_EDGES.map(value => ({ value, label: t(`colFadeEdge_${value}` as const) }))} />
            <GaPropSlider label={t("colFrameFade")} min={0} max={100} step={5} value={frame.fade ?? 0} onChange={fade => saveFrame(part, { ...frame, fade })} />
            <GaPropToggle label={t("colFrameBorder")} checked={frame.border.show} onChange={show => saveFrame(part, { ...frame, border: { ...frame.border, show } })} />
            {frame.border.show ? <>
              <GaPropColor label={t("adornColor")} value={frame.border.color} onChange={color => saveFrame(part, { ...frame, border: { ...frame.border, color } })} />
              <GaPropSlider label={t("colFrameBorderWidth")} min={1} max={12} step={1} value={frame.border.width} onChange={width => saveFrame(part, { ...frame, border: { ...frame.border, width } })} />
            </> : null}
          </GaPropGroup>
          <GaPropGroup title={t("colPropBg")}><BackgroundFields bg={frame.bg} onChange={bg => saveFrame(part, { ...frame, bg })} /></GaPropGroup>
          {!frame.adorn.layers.length ? <div className="ga-insp-section"><p className="ga-hint">{t("colInspectorEmpty")}</p></div> : null}
        </> : null}

        {layer ? <LayerGroups layer={layer} onChange={changeLayer} /> : null}

        {node === "grid" ? <>
          <GaPropGroup title={t("colSliderGroup")}>
            <GaPropSelect label={t("colSliderView")} value={mosaic.grid.view ?? "grid"} onChange={view => saveMosaic({ ...mosaic, grid: { ...mosaic.grid, view, slider: readSlider(view === (mosaic.grid.view ?? "grid") ? mosaic.grid.slider : undefined, view) } })}
              options={GRID_VIEWS.map(value => ({ value, label: t(`colSliderView_${value}` as TranslationKey) }))} />
            {mosaic.grid.slider && mosaic.grid.view && mosaic.grid.view !== "grid" ? <SliderFields slider={mosaic.grid.slider} games={games.filter(game => collection.games.includes(gameKey(game)))} onChange={slider => saveMosaic({ ...mosaic, grid: { ...mosaic.grid, slider } })} /> : null}
          </GaPropGroup>
          <GaPropGroup title={t("colInspectorLayout")}>
            <GaPropSelect label={t("colMosaicGridKind")} value={mosaic.grid.kind} onChange={kind => saveMosaic({ ...mosaic, grid: { ...mosaic.grid, kind } })}
              options={[{ value: "regular", label: t("colMosaicKindRegular") }, { value: "event", label: t("colMosaicKindEvent") }]} />
            <GaPropSelect label={t("colGridOrder")} value={grid.order} onChange={order => setCollectionGrid(id, { ...grid, order })}
              options={GRID_ORDERS.map(value => ({ value, label: t(value === "added" ? "colGridOrderAdded" : value === "az" ? "colGridOrderAz" : "colGridOrderZa") }))} />
            <GaPropSelect label={t("colGridSize")} value={grid.size} onChange={size => setCollectionGrid(id, { ...grid, size })}
              options={GRID_SIZES.map(value => ({ value, label: t(value === "s" ? "colGridSizeS" : value === "m" ? "colGridSizeM" : "colGridSizeL") }))} />
          </GaPropGroup>
          <GaPropGroup title={t("colMosaicBg")}>
            <GaPropSelect label={t("colBgType")} value={mosaic.grid.bg} onChange={bg => saveMosaic({ ...mosaic, grid: { ...mosaic.grid, bg } })}
              options={[{ value: "none", label: t("colMosaicBgNone") }, { value: "game", label: t("colMosaicBgGame") }, { value: "image", label: t("colMosaicBgImage") }]} />
            {mosaic.grid.bg === "image" ? <GaPropTool icon={<ImageIcon size={14} aria-hidden="true" />} label={t(mosaic.grid.art ? "colEditArtChange" : "colEditArtPick")} onClick={gridPicture.pick} /> : null}
            {mosaic.grid.bg === "image" ? <GaPropTool icon={<ImageIcon size={14} aria-hidden="true" />} label={t("colGridPickButton")} onClick={gridPicture.steamGrid} /> : null}
          </GaPropGroup>
          <GaPropGroup title={t("colPropGames")}>
            <CollectionPicker games={games} selected={picked} onChange={next => setCollectionGames(id, [...next, ...hidden])} min={rules.min} max={rules.max} />
          </GaPropGroup>
        </> : null}
      </div>
    </GaFloat>
    {asking ? <AppDialog tone="warning" title={t("colWizDelete")} message={t("colWizDeleteAsk", { name: collection.name })}
      confirmLabel={t("colWizDelete")} cancelLabel={t("noticeCancel")} onConfirm={remove} onClose={() => setAsking(false)} /> : null}
  </>;
}
export type { TranslationKey };
