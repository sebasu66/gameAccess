import { Settings } from "lucide-react";
import { GaIconButton } from "../components/ga/Buttons";
import { useI18n, type TranslationKey } from "../i18n";
import { openCollectionStudio, useCollectionEditor, type Collection, type CollectionPart } from "./collections";

export const PART_LABEL: Record<CollectionPart, TranslationKey> = {
  banner: "colGearBanner", stripes: "colGearStripes", view: "colGearView", games: "colGearGames", general: "colGearGeneral", grid: "colGearGrid", mbanner: "colGearBanner", mleft: "colMosaicLeft", mright: "colMosaicRight", panel: "colGearPanel",
};

/**
 * El engranaje de un componente de la colección (Seba, 2026-12-05): aparece solo mientras la colección está en modo
 * edición (el lápiz del camino de la cabecera) y abre los ajustes de **ese** componente, sin editores anidados.
 */
export default function CollectionGear({ collection, part, className }: { collection: Collection; part: CollectionPart; className?: string }) {
  const { t } = useI18n();
  const editing = useCollectionEditor() === collection.id;
  if (!editing) return null;
  const label = t("colGearAria", { part: t(PART_LABEL[part]) });
  return <GaIconButton className={["ga-col-gear", className].filter(Boolean).join(" ")} icon={<Settings size={16} aria-hidden="true" />} label={label} tip
    onClick={() => openCollectionStudio(collection.id, part)} />;
}
