import { useState } from "react";
import { Image as ImageIcon, Trash2 } from "lucide-react";
import { usePicturePicker } from "../../adorn/PictureField";
import { GaPropGroup, GaPropSelect, GaPropTool, GaPropTools } from "../../components/ga/Props";
import { useI18n } from "../../i18n";
import type { CatalogGame } from "../../types";
import { gameKey, setCollectionCover, type Collection } from "../collections";

/** «Portadas en esta colección»: a game shows another cover only on this collection's page (the same MCP does with collection_cover_set). */
export default function CollectionCovers({ collection, games }: { collection: Collection; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const own = games.filter(game => collection.games.includes(gameKey(game)));
  const [chosen, setChosen] = useState<number | undefined>(undefined);
  const current = chosen ?? (own[0] ? gameKey(own[0]) : undefined);
  const picker = usePicturePicker(source => { if (current !== undefined) setCollectionCover(collection.id, current, source); });
  if (!own.length) return null;
  const has = current !== undefined && collection.covers?.[String(current)];
  return <GaPropGroup title={t("colCoversTitle")}>
    {picker.input}
    <GaPropSelect label={t("colCoversGame")} value={String(current)} onChange={value => setChosen(Number(value))}
      options={own.map(game => ({ value: String(gameKey(game)), label: `${game.name}${collection.covers?.[String(gameKey(game))] ? " ●" : ""}` }))} />
    <p className="ga-hint">{t(has ? "colCoversOwn" : "colCoversUsual")}</p>
    <GaPropTools>
      <GaPropTool icon={<ImageIcon size={14} aria-hidden="true" />} label={t(has ? "colEditArtChange" : "colEditArtPick")} onClick={picker.pick} />
      <GaPropTool icon={<ImageIcon size={14} aria-hidden="true" />} label={t("colGridPickButton")} onClick={picker.steamGrid} />
      {has ? <GaPropTool icon={<Trash2 size={14} aria-hidden="true" />} label={t("colEditArtClear")} onClick={() => setCollectionCover(collection.id, current!, undefined)} /> : null}
    </GaPropTools>
  </GaPropGroup>;
}
