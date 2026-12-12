import { useState } from "react";
import { COLLECTION_ART_MAX, setCollectionAdorn, type AdornSlot, type Collection } from "../collections/collections";
import { useI18n } from "../i18n";
import { ADORN_RATIO, EMPTY_ADORN, editAdorn, useAdornEditing, type Adorn } from "./adorn";
import AdornEditor from "./AdornEditor";
import AdornStage from "./AdornStage";

export const adornKey = (collection: Collection, slot: AdornSlot) => `${collection.id}:${slot}`;

/** El adorno de un lugar de una colección (el banner o el panel del costado), con su editor cuando está abierto. */
export default function CollectionAdorn({ collection, slot }: { collection: Collection; slot: AdornSlot }) {
  const { t } = useI18n();
  const editing = useAdornEditing();
  const [error, setError] = useState("");
  const key = adornKey(collection, slot);
  const open = editing?.key === key;
  const adorn = collection.adorn?.[slot] ?? EMPTY_ADORN;
  const select = (layer: string | null) => editAdorn({ key, layer });
  const save = (next: Adorn) => setError(setCollectionAdorn(collection.id, slot, next) ? "" : t("colEditArtTooBig", { max: Math.round(COLLECTION_ART_MAX / 1000) }));

  return <>
    <AdornStage adorn={adorn} ratio={ADORN_RATIO[slot]} selected={open ? editing.layer : undefined} onSelect={open ? select : undefined}
      onMove={open ? (id, x, y) => save({ ...adorn, layers: adorn.layers.map(layer => layer.id === id ? { ...layer, x, y } : layer) }) : undefined} />
    {open ? <AdornEditor title={t(slot === "banner" ? "adornBannerTitle" : "adornSideTitle")} adorn={adorn} selected={editing.layer}
      error={error} onSelect={select} onChange={save} onClose={() => editAdorn(null)} /> : null}
  </>;
}
