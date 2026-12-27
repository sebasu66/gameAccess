import { useEffect, useMemo, useRef, useState } from "react";
import { Image as ImageIcon, LayoutGrid, PanelRight, Rows3, Sparkles } from "lucide-react";
import { editAdorn } from "../../adorn/adorn";
import { adornKey } from "../../adorn/CollectionAdorn";
import AppDialog from "../../AppDialog";
import { GaPropButton, GaPropButtons, GaPropGroup, GaPropSelect, GaPropThumbs, GaPropToggle } from "../../components/ga/Props";
import type { GaTreeNode } from "../../components/ga/Tree";
import { useI18n } from "../../i18n";
import type { CatalogGame } from "../../types";
import { CHARACTERS, DEFAULT_CHARACTER } from "../characters";
import CollectionPicker from "../CollectionGamePicker";
import { pickPicture } from "../pickPicture";
import {
  COLLECTION_ART_MAX, DEFAULT_GRID, GRID_ARTS, GRID_ORDERS, GRID_SIZES, LAYOUT_RULES, gameKey, layoutAllowsPanel,
  openCollectionStudio, setCollectionArt, setCollectionCharacter, setCollectionGames, setCollectionGrid, setCollectionPanel,
  layoutHasGrid, useCollections, type Collection, type CollectionPart,
} from "../collections";
import JukeboxSettings from "../jukebox/JukeboxSettings";
import CollectionInspectorShell from "./CollectionInspectorShell";
import "../collection-editor.css";

/** El nodo del árbol que abre cada engranaje. */
const NODE: Partial<Record<CollectionPart, string>> = { games: "games", grid: "grid", panel: "panel" };

/**
 * El **inspector** de las colecciones sin piezas propias (rocola, domo, grillas; Seba, 2026-12-10): la misma ventana
 * flotante que las demás, con la colección, sus juegos, el orden y el panel del costado en el árbol. Todo se guarda al
 * tocarlo.
 */
export default function SimpleInspector({ collection: first, part, games }: { collection: Collection; part: CollectionPart; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const id = first.id;
  const collection = useCollections().find(item => item.id === id);
  const [node, setNode] = useState(NODE[part] ?? "root");
  const [tooBig, setTooBig] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const available = useMemo(() => new Set(games.map(gameKey)), [games]);
  useEffect(() => () => editAdorn(null), []);
  if (!collection) return null;

  const rules = LAYOUT_RULES[collection.layout];
  const grid = collection.grid ?? DEFAULT_GRID;
  const close = () => openCollectionStudio(null);
  // Lo guardado de un juego que ya no se puede jugar se oculta, no se borra.
  const shown = collection.games.filter(key => available.has(key));
  const hidden = collection.games.filter(key => !available.has(key));
  const panel = layoutAllowsPanel(collection.layout);

  const pickArt = (chosen: File | undefined) => {
    if (!chosen) return;
    const reader = new FileReader();
    reader.onload = () => { if (!setCollectionArt(id, String(reader.result))) setTooBig(true); };
    reader.readAsDataURL(chosen);
  };

  const parts: GaTreeNode[] = [
    { id: "games", label: t("colGearGames"), icon: <LayoutGrid size={14} aria-hidden="true" /> },
    ...(layoutHasGrid(collection.layout) ? [{ id: "grid", label: t("colGearGrid"), icon: <Rows3 size={14} aria-hidden="true" /> }] : []),
    ...(panel && collection.panel ? [{ id: "panel", label: t("colGearPanel"), icon: <PanelRight size={14} aria-hidden="true" /> }] : []),
  ];
  const own = <>
    {panel ? <div className="ga-insp-section"><GaPropToggle label={t("colCreatePanel")} checked={collection.panel === true} onChange={on => setCollectionPanel(id, on)} /></div> : null}
    {collection.layout === "rocola" ? <GaPropGroup title={<><Sparkles size={14} aria-hidden="true" /> {t("colJukeEffect")}</>}><JukeboxSettings /></GaPropGroup> : null}
  </>;

  return <>
    <CollectionInspectorShell collection={collection} games={games} parts={parts} rootExtra={own} selected={node} onSelect={setNode} onClose={close}>
      {node === "games" ? <GaPropGroup title={t("colPropGames")}>
        <CollectionPicker collectionId={id} games={games} selected={shown} onChange={next => setCollectionGames(id, [...next, ...hidden])} min={rules.min} max={rules.max} />
      </GaPropGroup> : null}

      {node === "grid" ? <GaPropGroup title={t("colGearGrid")}>
        <GaPropSelect label={t("colGridOrder")} value={grid.order} onChange={order => setCollectionGrid(id, { ...grid, order })}
          options={GRID_ORDERS.map(value => ({ value, label: t(value === "added" ? "colGridOrderAdded" : value === "az" ? "colGridOrderAz" : "colGridOrderZa") }))} />
        {collection.layout === "mosaico" ? <GaPropSelect label={t("colGridSize")} value={grid.size} onChange={size => setCollectionGrid(id, { ...grid, size })}
          options={GRID_SIZES.map(value => ({ value, label: t(value === "s" ? "colGridSizeS" : value === "m" ? "colGridSizeM" : "colGridSizeL") }))} /> : null}
        {collection.layout === "domo" ? <GaPropSelect label={t("colGridArt")} value={grid.art} onChange={art => setCollectionGrid(id, { ...grid, art })}
          options={GRID_ARTS.map(value => ({ value, label: t(value === "cover" ? "colGridArtCover" : "colGridArtWide") }))} /> : null}
      </GaPropGroup> : null}

      {node === "panel" ? <>
        <GaPropGroup title={t("colEditCharacter")}>
          <GaPropThumbs items={CHARACTERS.map(face => ({ id: face.id, name: face.name, url: face.src }))}
            value={collection.art ? undefined : collection.character ?? DEFAULT_CHARACTER} onPick={face => setCollectionCharacter(id, face)} />
        </GaPropGroup>
        <GaPropGroup title={t("colEditArt")}>
          {collection.art ? <img className="ga-col-edit-art" src={collection.art} alt="" draggable={false} /> : null}
          <input ref={file} className="ga-visually-hidden" type="file" accept="image/*" tabIndex={-1}
            onChange={event => { pickArt(event.target.files?.[0]); event.target.value = ""; }} />
          <GaPropButtons>
            <GaPropButton icon={<ImageIcon size={14} aria-hidden="true" />} onClick={() => void pickPicture(file.current, t("artImagesFilter"), pickArt)}>{t(collection.art ? "colEditArtChange" : "colEditArtPick")}</GaPropButton>
            {collection.art ? <GaPropButton onClick={() => setCollectionArt(id, undefined)}>{t("colEditArtClear")}</GaPropButton> : null}
            <GaPropButton onClick={() => { close(); editAdorn({ key: adornKey(collection, "side"), layer: null }); }}>{t("adornSideTitle")}</GaPropButton>
          </GaPropButtons>
        </GaPropGroup>
      </> : null}
    </CollectionInspectorShell>
    {tooBig ? <AppDialog tone="warning" title={t("colEditArt")} message={t("colEditArtTooBig", { max: Math.round(COLLECTION_ART_MAX / 1000) })} onClose={() => setTooBig(false)} /> : null}
  </>;
}
