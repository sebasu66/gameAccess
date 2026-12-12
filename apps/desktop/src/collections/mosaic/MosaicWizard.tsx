import { useEffect, useMemo, useState } from "react";
import { GaButton } from "../../components/ga/Buttons";
import { useI18n } from "../../i18n";
import type { CatalogGame } from "../../types";
import { LAYOUT_RULES, gameKey, mosaicOf, useCollections, type MosaicPart } from "../collections";
import CollectionInspector, { nodePart } from "../inspector/CollectionInspector";

const ORDER: readonly MosaicPart[] = ["banner", "left", "right", "grid"];

/**
 * Los pasos siguientes al layout (Seba, 2026-12-05): el inspector de la colección con sus pasos. «Siguiente parte» elige
 * la parte que sigue en el árbol y la última pide guardar; la parte actual queda marcada en el plano (`onPart`). Se puede
 * elegir cualquier otra cosa del árbol en cualquier momento.
 */
export default function MosaicWizard({ id, games, onPart, onSave, onBack }: {
  id: string; games: readonly CatalogGame[]; onPart: (part: MosaicPart) => void; onSave: () => void; onBack: () => void;
}) {
  const { t } = useI18n();
  const collection = useCollections().find(item => item.id === id);
  const mosaic = collection ? mosaicOf(collection) : undefined;
  const steps = useMemo(() => ORDER.filter(part => part === "grid" || mosaic?.[part].on), [mosaic?.banner.on, mosaic?.left.on, mosaic?.right.on]);
  const [node, setNode] = useState<string>(steps[0] ?? "grid");
  const part = nodePart(node);
  const at = Math.max(0, steps.indexOf(part ?? "grid"));
  useEffect(() => { if (part) onPart(part); }, [part]);
  if (!collection) return null;
  const available = new Set(games.map(gameKey));
  const usable = collection.games.filter(key => available.has(key)).length;
  const last = at >= steps.length - 1;
  return <CollectionInspector id={id} games={games} node={node} onNode={setNode} onClose={onBack}
    wizard={{
      lead: t("colMosaicStep", { n: at + 1, m: steps.length }),
      foot: <>
        <GaButton onClick={() => (at ? setNode(steps[at - 1]) : onBack())}>{t("colCreateBack")}</GaButton>
        {last
          ? <GaButton variant="primary" disabled={usable < LAYOUT_RULES.mosaico.min} onClick={onSave}>{t("colMosaicSave")}</GaButton>
          : <GaButton variant="primary" onClick={() => setNode(steps[at + 1])}>{t("colMosaicNext")}</GaButton>}
      </>,
    }} />;
}
