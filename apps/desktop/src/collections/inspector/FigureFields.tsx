import { Image as ImageIcon, RotateCcw } from "lucide-react";
import { usePicturePicker } from "../../adorn/PictureField";
import { GaPropButton, GaPropButtons, GaPropGroup, GaPropSelect, GaPropSlider, GaPropThumbs, GaPropToggle } from "../../components/ga/Props";
import { useI18n } from "../../i18n";
import { ARCH_FIGURES } from "../arch/archGames";
import { FIGURE_LIMITS, setCollectionFigure, type Collection, type FigureSetup } from "../collections";

/** Los ajustes de una miniatura: verla u ocultarla, acomodarla dentro de su lugar y cambiarle la figura. */
export default function FigureFields({ collection, game, onTooBig }: { collection: Collection; game: number; onTooBig: () => void }) {
  const { t } = useI18n();
  const setup = collection.figures?.[String(game)] ?? {};
  const save = (change: FigureSetup) => { if (!setCollectionFigure(collection.id, game, change)) onTooBig(); };
  const picker = usePicturePicker(art => save({ art }));
  return <>
    <GaPropGroup title={t("colFigure")}>
      <GaPropToggle label={t("colFigureShow")} checked={!setup.hidden} onChange={on => save({ hidden: !on })} />
      <GaPropSlider label={t("colFigureShift")} min={-FIGURE_LIMITS.shift} max={FIGURE_LIMITS.shift} step={.5} value={setup.shift ?? 0} onChange={shift => save({ shift })} />
      <GaPropSelect label={t("colFigureRow")} value={setup.row ?? "auto"} onChange={row => save({ row: row === "auto" ? undefined : row })}
        options={[{ value: "auto", label: t("colFigureRowAuto") }, { value: "front", label: t("colFigureRowFront") }, { value: "back", label: t("colFigureRowBack") }]} />
      <GaPropSlider label={t("colFigureSize")} min={FIGURE_LIMITS.minSize} max={FIGURE_LIMITS.maxSize} step={.05} value={setup.size ?? 1} onChange={size => save({ size })} />
      <p className="ga-hint">{t("colFigureHint")}</p>
    </GaPropGroup>
    <GaPropGroup title={t("colFigureArt")}>
      {picker.input}
      <GaPropThumbs items={ARCH_FIGURES} value={setup.art} onPick={art => save({ art })} />
      <GaPropButtons>
        <GaPropButton icon={<ImageIcon size={14} aria-hidden="true" />} onClick={picker.pick}>{t("studioFromFile")}</GaPropButton>
        <GaPropButton icon={<RotateCcw size={14} aria-hidden="true" />} onClick={() => setCollectionFigure(collection.id, game, undefined)}>{t("colFigureReset")}</GaPropButton>
      </GaPropButtons>
    </GaPropGroup>
  </>;
}
