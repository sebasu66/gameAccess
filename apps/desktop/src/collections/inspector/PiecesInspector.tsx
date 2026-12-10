import { useEffect, useState } from "react";
import { Folder, Gamepad2, LayoutGrid, PanelTop, RotateCcw, Trash2 } from "lucide-react";
import { editAdorn, newLayer, type Adorn, type AdornKind, type AdornLayer } from "../../adorn/adorn";
import { LayerGroups, layerIcon, layerName } from "../../adorn/AdornLayers";
import AppDialog from "../../AppDialog";
import { GaButton } from "../../components/ga/Buttons";
import GaInspector from "../../components/ga/Inspector";
import { GaPropGroup, GaPropRow, GaPropSelect, GaPropSlider, GaPropTool, GaPropToggle } from "../../components/ga/Props";
import type { GaTreeNode } from "../../components/ga/Tree";
import { useI18n } from "../../i18n";
import { selectNavigationSection } from "../../navigation/navigationSelection";
import { withPageTransition } from "../../navigation/pageTransition";
import type { CatalogGame } from "../../types";
import CollectionPicker from "../CollectionGamePicker";
import { useGameText } from "../CollectionRace";
import {
  COLLECTION_ART_MAX, LAYOUT_RULES, deleteCollection, gameKey, gamesOfCollection, isStripeLayout, openCollectionEditor, openCollectionStudio, renameCollection,
  setCollectionAdorn, setCollectionGames, setCollectionHome, setCollectionRace, useCollections, type Collection,
} from "../collections";
import { partSpot } from "../mosaic/partSpot";
import { assignStripe, RACE_BARS, RACE_DEFAULT_BARS, RACE_TONES, raceLook, raceStripes, type RaceBars, type RaceSlot, type RaceTemplate } from "../raceTemplate";
import PictureChoices from "../studio/PictureChoices";
import ViewTab from "../studio/ViewTab";
import { DEFAULT_TEMPLATE } from "../templates";
import AddChildMenu from "./AddChildMenu";
import "../collection-editor.css";
import "../studio/collection-studio.css";

/** La capa que hace de fondo del banner. */
const BACKGROUND = "fondo";

/** El nodo del árbol que abre cada engranaje: `root`, `banner`, `games`, una pieza (`game/2`) o un elemento del banner (`banner/ab12`). */
export const PIECES_NODE: Record<string, string> = { general: "root", view: "root", banner: "banner", stripes: "games", games: "games" };

/**
 * El **inspector** de las colecciones de una pieza por juego (barras, portada, miniaturas y librería; Seba,
 * 2026-12-09): el mismo árbol que el del mosaico. Arriba, la colección, sus juegos (uno por rama) y su banner; abajo,
 * las propiedades de lo elegido. En cada juego se puede poner otro en su lugar.
 */
export default function PiecesInspector({ collection: first, part, games }: { collection: Collection; part: string; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const id = first.id;
  const collection = useCollections().find(item => item.id === id);
  const [node, setNode] = useState(PIECES_NODE[part] ?? "root");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [spot] = useState(() => partSpot("grid", 340));
  useEffect(() => () => editAdorn(null), []);

  const stripes = collection ? isStripeLayout(collection.layout) : false;
  // Sin franjas armadas, la página muestra los juegos en orden: el árbol parte de lo mismo que se ve.
  const saved: RaceTemplate = collection?.race ?? {};
  const race: RaceTemplate = !collection || !stripes || saved.stripes ? saved
    : { ...saved, stripes: gamesOfCollection(games, collection).slice(0, saved.bars ?? RACE_DEFAULT_BARS).map(gameKey) };
  /** Un lugar por pieza; en las franjas puede haber lugares vacíos. */
  const places: ReadonlyArray<number | null> = !collection ? [] : stripes ? raceStripes(race) : collection.games;
  const place = node.startsWith("game/") ? Number(node.slice(5)) : -1;
  const key = place >= 0 ? places[place] ?? null : null;
  const game = key === null ? undefined : games.find(item => gameKey(item) === key);
  const found = useGameText(game);
  if (!collection) return null;

  const rules = LAYOUT_RULES[collection.layout];
  const banner = collection.layout === "carreras";
  const adorn = collection.adorn?.banner ?? { ...DEFAULT_TEMPLATE.banner, layers: [] };
  const layer = node.startsWith("banner/") ? adorn.layers.find(item => item.id === node.slice(7)) : undefined;
  const nameOf = (each: number | null) => each === null ? t("studioStripeEmpty") : games.find(item => gameKey(item) === each)?.name ?? t("colPieceUnknown");

  const tooBig = () => setError(t("colEditArtTooBig", { max: Math.round(COLLECTION_ART_MAX / 1000) }));
  const saveRace = (next: RaceTemplate) => {
    if (!setCollectionRace(id, next)) { tooBig(); return; }
    // Con menos franjas, los que quedan afuera se guardan: vuelven al agregar franjas.
    setCollectionGames(id, (next.stripes ?? []).filter((each): each is number => each !== null));
    setError("");
  };
  const saveAdorn = (next: Partial<Adorn>) => { if (setCollectionAdorn(id, "banner", { ...adorn, ...next })) setError(""); else tooBig(); };
  const saveLayers = (layers: AdornLayer[]) => saveAdorn({ layers });
  const setup = race.setup ?? {};
  const background = adorn.layers.find(item => item.id === BACKGROUND);
  const setBackground = (src: string | undefined) => {
    const rest = adorn.layers.filter(item => item.id !== BACKGROUND);
    const made = src ? [background ? { ...background, src } : newLayer("image", { id: BACKGROUND, src, size: 104, depth: 10, motion: "none" })] : [];
    saveLayers([...made, ...rest]);
  };
  const addLayer = (kind: AdornKind) => {
    const made = newLayer(kind, kind === "text" ? { text: t("adornNewText"), depth: 70 } : { depth: 60 });
    saveLayers([...adorn.layers, made]);
    setNode(`banner/${made.id}`);
  };

  /** Pone un juego en el lugar elegido. Si ya estaba en otro, los dos intercambian. */
  const assign = (next: number) => {
    if (stripes) { saveRace(assignStripe(race, place, next)); return; }
    const list = [...collection.games];
    const at = list.indexOf(next);
    if (at >= 0) list[at] = list[place];
    list[place] = next;
    setCollectionGames(id, list);
  };
  const removePiece = () => {
    if (stripes) saveRace(assignStripe(race, place, null));
    else setCollectionGames(id, collection.games.filter((_, index) => index !== place));
    setNode("games");
  };
  /** Los elegidos en la grilla: en las franjas, los que siguen quedan donde estaban y los nuevos ocupan los huecos. */
  const choose = (next: number[]) => {
    if (!stripes) { setCollectionGames(id, next); return; }
    const kept: Array<number | null> = raceStripes(race).map(each => each !== null && next.includes(each) ? each : null);
    const fresh = next.filter(each => !kept.includes(each));
    const filled = kept.map(each => each ?? fresh.shift() ?? null);
    while (fresh.length && filled.length < rules.max) filled.push(fresh.shift()!);
    saveRace({ ...race, bars: Math.max(rules.min, filled.length) as RaceBars, stripes: filled });
  };
  /** Arrastrar un juego en el árbol lo cambia de lugar. */
  const move = (moved: string, parent: string | null, index: number) => {
    if (parent !== "games" || !moved.startsWith("game/")) return;
    const from = Number(moved.slice(5));
    const list = [...places];
    const [item] = list.splice(from, 1);
    const to = index > from ? index - 1 : index;
    list.splice(to, 0, item);
    if (stripes) saveRace({ ...race, stripes: list });
    else setCollectionGames(id, list as number[]);
    setNode(`game/${to}`);
  };

  const gamesLabel = t(stripes ? "studioTabStripes" : collection.layout === "arco" ? "colWidgetFigures" : "colPropGames");
  const tree: GaTreeNode[] = [{
    id: "root", label: collection.name, icon: <Folder size={14} aria-hidden="true" />,
    children: [
      {
        id: "games", label: gamesLabel, icon: <LayoutGrid size={14} aria-hidden="true" />, accepts: true,
        children: places.map((each, index) => ({ id: `game/${index}`, label: `${index + 1} · ${nameOf(each)}`, icon: <Gamepad2 size={14} aria-hidden="true" />, movable: true })),
      },
      ...(banner ? [{
        id: "banner", label: t("colGearBanner"), icon: <PanelTop size={14} aria-hidden="true" />,
        actions: <AddChildMenu compact target={t("colGearBanner")} onPick={addLayer} />,
        children: adorn.layers.slice().sort((a, b) => b.depth - a.depth).map(item => ({ id: `banner/${item.id}`, label: layerName(item, t), icon: layerIcon(item.kind), visible: !item.hidden })),
      }] : []),
    ],
  }];
  const toggle = (target: string, visible: boolean) => saveLayers(adorn.layers.map(item => `banner/${item.id}` === target ? { ...item, hidden: !visible } : item));

  const slot = key === null ? undefined : race.games?.[key];
  const look = key === null ? undefined : raceLook(race, key, place);
  const saveSlot = (change: RaceSlot) => { if (key !== null) saveRace({ ...race, games: { ...race.games, [key]: { ...slot, ...change } } }); };
  // Back to Play › Grid, chosen in the menu too: the page that was open no longer exists.
  const remove = () => { withPageTransition(() => { selectNavigationSection("play", "all"); deleteCollection(id); }); openCollectionEditor(null); openCollectionStudio(null); };

  return <div onKeyDown={event => event.stopPropagation()}>
    <GaInspector id="col-inspector" place={spot} onClose={() => openCollectionStudio(null)} nodes={tree} selected={node} onSelect={setNode}
      onToggle={toggle} onMove={move} treeLabel={t("colInspectorTree")}
      tools={<div className="ga-insp-tools" role="toolbar" aria-label={t("colInspectorChildren")}>
        {node === "banner" || layer ? <AddChildMenu target={t("colGearBanner")} onPick={addLayer} /> : null}
        {layer ? <GaPropTool icon={<Trash2 size={14} aria-hidden="true" />} label={t("adornRemove")} onClick={() => { saveLayers(adorn.layers.filter(item => item.id !== layer.id)); setNode("banner"); }} /> : null}
        {place >= 0 && key !== null ? <GaPropTool icon={<Trash2 size={14} aria-hidden="true" />} label={t("colPieceRemove")} onClick={removePiece} /> : null}
      </div>}>
      {error ? <p className="ga-status is-error ga-insp-error" role="alert">{error}</p> : null}

      {node === "root" ? <div className="ga-insp-section ga-stack">
        {stripes
          ? <ViewTab design={{ name: collection.name, race }} onChange={next => { if (next.name?.trim()) renameCollection(id, next.name); if (next.race) saveRace(next.race); }} />
          : <GaPropRow label={t("colWizNameLabel")}>
            <input type="text" value={collection.name} maxLength={60} onChange={event => { if (event.target.value.trim()) renameCollection(id, event.target.value); }} />
          </GaPropRow>}
        <GaPropToggle label={t("colHome")} checked={collection.home === true} onChange={on => setCollectionHome(id, on)} />
        <p className="ga-hint">{t("colHomeHint")}</p>
        <GaButton variant="danger" icon={<Trash2 size={14} aria-hidden="true" />} onClick={() => setAsking(true)}>{t("colWizDelete")}</GaButton>
      </div> : null}

      {node === "banner" ? <>
        <GaPropGroup title={t("colGearBanner")}>
          <GaPropRow label={t("studioTitleField")}>
            <input type="text" maxLength={60} value={setup.title ?? ""} placeholder={collection.name} onChange={event => saveRace({ ...race, setup: { ...setup, title: event.target.value || undefined } })} />
          </GaPropRow>
          <GaPropToggle label={t("studioEmblem")} checked={setup.emblem !== false} onChange={emblem => saveRace({ ...race, setup: { ...setup, emblem } })} />
          <GaPropSlider label={t("studioParallaxAmount")} min={0} max={2} step={.1} value={adorn.parallax ?? 1} onChange={parallax => saveAdorn({ parallax })} />
          <GaPropSlider label={t("studioSmokeAmount")} min={0} max={1.5} step={.1} value={adorn.smoke ?? 1} onChange={smoke => saveAdorn({ smoke })} />
          <GaPropSlider label={t("adornFocus")} min={0} max={20} step={1} value={adorn.focus} onChange={focus => saveAdorn({ focus })} />
        </GaPropGroup>
        <GaPropGroup title={t("studioBackground")}>
          <PictureChoices label={t("studioBackground")} set={DEFAULT_TEMPLATE.gallery} kind="fondos" value={background?.src}
            none={{ label: t("studioNone"), pressed: !background }} onPick={setBackground} />
        </GaPropGroup>
        <GaPropGroup title={t("studioAddCutout")} defaultOpen={false}>
          <PictureChoices label={t("studioAddCutout")} set={DEFAULT_TEMPLATE.gallery} kind="recortes"
            onPick={src => { if (src) saveLayers([...adorn.layers, newLayer("image", { src, size: 30, depth: 70, motion: "none" })]); }} />
        </GaPropGroup>
        <div className="ga-insp-section">
          <GaButton icon={<RotateCcw size={14} aria-hidden="true" />} onClick={() => saveAdorn(DEFAULT_TEMPLATE.banner)}>{t("studioDesignReset")}</GaButton>
        </div>
      </> : null}
      {layer ? <LayerGroups layer={layer} onChange={extra => saveLayers(adorn.layers.map(item => item.id === layer.id ? { ...item, ...extra } : item))} /> : null}

      {node === "games" ? <>
        {stripes ? <GaPropGroup title={t("studioBars")}>
          <GaPropSelect label={t("studioBars")} value={String(places.length)} onChange={count => saveRace({ ...race, bars: Number(count) as RaceBars })}
            options={RACE_BARS.map(count => ({ value: String(count), label: String(count) }))} />
        </GaPropGroup> : null}
        <GaPropGroup title={t("colPropGames")}>
          <CollectionPicker collectionId={id} games={games} selected={places.filter((each): each is number => each !== null)} onChange={choose} min={rules.min} max={rules.max} />
        </GaPropGroup>
      </> : null}

      {place >= 0 && place < places.length ? <>
        <GaPropGroup key={`game-${place}`} title={t("colPieceGame")}>
          <CollectionPicker single collectionId={id} games={games} selected={key === null ? [] : [key]} onChange={next => { if (next[0] !== undefined) assign(next[0]); }} min={1} max={1} />
        </GaPropGroup>
        {stripes && look ? <GaPropGroup title={t("studioArt")}>
          <div className="ga-stack">
            <PictureChoices label={t("studioArt")} set={DEFAULT_TEMPLATE.gallery} kind="juegos" value={look.art}
              none={{ label: t("studioArtGame"), pressed: !look.art }} onPick={art => saveSlot({ art })} />
            <div className="ga-col-edit-group" role="group" aria-label={t("studioTone")}>
              <span className="ga-col-edit-head">{t("studioTone")}</span>
              <div className="ga-col-edit-choices">
                {RACE_TONES.map((tone, index) => <button key={tone} type="button" className="ga-col-edit-choice ga-race-swatch" data-tone={tone}
                  aria-pressed={look.tone === tone} aria-label={t("studioToneN", { n: index + 1 })} onClick={() => saveSlot({ tone })} />)}
              </div>
            </div>
            <label className="ga-path-control">
              <span>{t("studioNumber")}</span>
              <input type="text" maxLength={3} value={slot?.number ?? ""} placeholder={look.number} onChange={event => saveSlot({ number: event.target.value || undefined })} />
            </label>
            <label className="ga-path-control">
              <span>{t("studioText")}</span>
              <textarea rows={3} maxLength={400} value={slot?.text ?? ""} placeholder={found} onChange={event => saveSlot({ text: event.target.value || undefined })} />
            </label>
            <p className="ga-hint">{t("studioTextHint")}</p>
          </div>
        </GaPropGroup> : null}
      </> : null}
    </GaInspector>
    {asking ? <AppDialog tone="warning" title={t("colWizDelete")} message={t("colWizDeleteAsk", { name: collection.name })}
      confirmLabel={t("colWizDelete")} cancelLabel={t("noticeCancel")} onConfirm={remove} onClose={() => setAsking(false)} /> : null}
  </div>;
}
