import { Image as ImageIcon, Trash2 } from "lucide-react";
import type { CSSProperties } from "react";
import { GaPropColor, GaPropSelect, GaPropSlider, GaPropTool, GaPropTools } from "../../components/ga/Props";
import { useOwnPictures } from "../../gameImages";
import { useI18n } from "../../i18n";
import { usePicturePicker } from "../../adorn/PictureField";
import { withAlpha, type BackgroundKind, type PartBackground } from "./background";
import "./parts.css";

/** El fondo de un marco, detrás de todo lo demás. */
export function PartBackgroundView({ bg }: { bg: PartBackground }) {
  const picture = useOwnPictures([bg.kind === "image" ? bg.art : undefined]).get(bg.art ?? "") || undefined;
  if (bg.kind === "none") return null;
  const style = { "--ga-part-bg-a": withAlpha(bg.color, bg.alpha), "--ga-part-bg-b": withAlpha(bg.color2, bg.alpha2), "--ga-part-bg-angle": `${bg.angle}deg` } as CSSProperties;
  if (bg.kind === "image") return picture ? <img className="ga-part-bg" data-kind="image" src={picture} alt="" draggable={false} style={{ opacity: bg.alpha }} /> : null;
  return <span className="ga-part-bg" data-kind={bg.kind} style={style} />;
}

/** El editor del fondo: el mismo en cualquier marco. */
export function BackgroundFields({ bg, onChange }: { bg: PartBackground; onChange: (next: PartBackground) => void }) {
  const { t } = useI18n();
  const picker = usePicturePicker(art => onChange({ ...bg, art }));
  const labels: Record<BackgroundKind, string> = { none: t("colBgNone"), color: t("colBgColor"), gradient: t("colBgGradient"), image: t("colBgImage") };
  return <>
    {picker.input}
    <GaPropSelect label={t("colBgType")} value={bg.kind} onChange={kind => onChange({ ...bg, kind })}
      options={(["none", "color", "gradient", "image"] as const).map(value => ({ value, label: labels[value] }))} />
    {bg.kind === "color" || bg.kind === "gradient" ? <>
      <GaPropColor label={t("adornColor")} value={bg.color} onChange={color => onChange({ ...bg, color })} />
      <GaPropSlider label={t("colBgAlpha")} min={0} max={1} step={.05} value={bg.alpha} onChange={alpha => onChange({ ...bg, alpha })} />
    </> : null}
    {bg.kind === "gradient" ? <>
      <GaPropColor label={t("colBgColor2")} value={bg.color2} onChange={color2 => onChange({ ...bg, color2 })} />
      <GaPropSlider label={t("colBgAlpha2")} min={0} max={1} step={.05} value={bg.alpha2} onChange={alpha2 => onChange({ ...bg, alpha2 })} />
      <GaPropSlider label={t("colBgAngle")} min={0} max={360} step={5} value={bg.angle} onChange={angle => onChange({ ...bg, angle })} />
    </> : null}
    {bg.kind === "image" ? <GaPropSlider label={t("colBgAlpha")} min={0} max={1} step={.05} value={bg.alpha} onChange={alpha => onChange({ ...bg, alpha })} /> : null}
    {bg.kind === "image" ? <GaPropTools>
      <GaPropTool icon={<ImageIcon size={14} aria-hidden="true" />} label={t(bg.art ? "colEditArtChange" : "colEditArtPick")} onClick={picker.pick} />
      <GaPropTool icon={<ImageIcon size={14} aria-hidden="true" />} label={t("colGridPickButton")} onClick={picker.steamGrid} />
      {bg.art ? <GaPropTool icon={<Trash2 size={14} aria-hidden="true" />} label={t("colEditArtClear")} onClick={() => onChange({ ...bg, art: undefined })} /> : null}
    </GaPropTools> : null}
  </>;
}
