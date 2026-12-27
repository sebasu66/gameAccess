import { useState } from "react";
import { Cloud, Copy, Eraser, Image as ImageIcon, Shapes, Trash2, Type } from "lucide-react";
import { GaLayerList, GaPropColor, GaPropGroup, GaPropRow, GaPropSelect, GaPropSlider, GaPropText, GaPropThumbs, GaPropTool, GaPropToggle, GaPropTools } from "../components/ga/Props";
import { useI18n } from "../i18n";
import type { TranslationKey } from "../i18n";
import "../collections/collection-editor.css";
import { ADORN_ALIGNS, ADORN_BLENDS, ADORN_FONTS, ADORN_MOTIONS, newLayer, type Adorn, type AdornAlign, type AdornBlend, type AdornFont, type AdornKind, type AdornLayer, type AdornMotion } from "./adorn";
import { ADORN_ICON_NAMES } from "./icons";
import { usePicturePicker } from "./PictureField";
import { GAME_MARKS, markText, type GameMark } from "./gameMarks";
import { useRemoveBackground } from "./useRemoveBackground";
import { galleryByKind, GALLERY_LAYER_KINDS, type GalleryKind } from "../collections/gallery";

export const KIND: Record<AdornKind, TranslationKey> = { image: "adornImage", text: "adornText", smoke: "adornSmoke", icon: "adornIcon" };
export const BLEND: Record<AdornBlend, TranslationKey> = {
  normal: "adornBlendNormal", screen: "adornBlendScreen", multiply: "adornBlendMultiply", overlay: "adornBlendOverlay",
  "soft-light": "adornBlendSoft", lighten: "adornBlendLighten", "color-dodge": "adornBlendDodge", darken: "adornBlend_darken", "color-burn": "adornBlend_color-burn",
  "hard-light": "adornBlend_hard-light", difference: "adornBlend_difference", exclusion: "adornBlend_exclusion", hue: "adornBlend_hue", saturation: "adornBlend_saturation",
  color: "adornBlend_color", luminosity: "adornBlend_luminosity",
};
const MOTION: Record<AdornMotion, TranslationKey> = {
  none: "adornMotionNone", float: "adornMotionFloat", sway: "adornMotionSway", spin: "adornMotionSpin", "spin-back": "adornMotionSpinBack",
};
const FONT: Record<AdornFont, TranslationKey> = {
  display: "adornFontDisplay", text: "adornFontText", mono: "adornFontMono", scene: "adornFont_scene", round: "adornFont_round", tech: "adornFont_tech", condensed: "adornFont_condensed",
  narrow: "adornFont_narrow", slab: "adornFont_slab", sport: "adornFont_sport", retro: "adornFont_retro", ui: "adornFont_ui", serif: "adornFont_serif", script: "adornFont_script",
};
const ALIGN: Record<AdornAlign, TranslationKey> = { start: "adornAlign_start", center: "adornAlign_center", end: "adornAlign_end" };
type Num = { [K in keyof AdornLayer]-?: AdornLayer[K] extends number ? K : never }[keyof AdornLayer];
type Slider = readonly [Num, TranslationKey, number, number, number];
const PLACE: readonly Slider[] = [["x", "adornX", -50, 150, .5], ["y", "adornY", -50, 150, .5], ["size", "adornSize", 1, 300, 1], ["depth", "adornDepth", 0, 100, 1]];
const TRANSFORM: readonly Slider[] = [["rotate", "adornRotate", -360, 360, 1], ["stretch", "adornStretch", 10, 400, 1], ["skewX", "adornSkewX", -80, 80, 1], ["skewY", "adornSkewY", -80, 80, 1]];
const PARALLAX: readonly Slider[] = [["parallaxX", "adornParallaxX", 0, 3, .1], ["parallaxY", "adornParallaxY", 0, 3, .1]];
const LOOK: readonly Slider[] = [["opacity", "adornOpacity", 0, 1, .05], ["blur", "adornBlur", 0, 40, .5]];
const ADJUST: readonly Slider[] = [["brightness", "adornBrightness", 0, 300, 1], ["contrast", "adornContrast", 0, 300, 1], ["saturate", "adornSaturate", 0, 300, 1], ["hue", "adornHue", -180, 180, 1],
  ["gray", "adornGray", 0, 1, .05], ["sepia", "adornSepia", 0, 1, .05], ["invert", "adornInvert", 0, 1, .05]];
const SHADOW: readonly Slider[] = [["shadowAlpha", "adornShadowAlpha", 0, 1, .05], ["shadowBlur", "adornShadowBlur", 0, 100, 1], ["shadowX", "adornShadowX", -100, 100, 1], ["shadowY", "adornShadowY", -100, 100, 1]];

export const layerName = (item: AdornLayer, label: (key: TranslationKey) => string) => item.kind === "text" && item.text ? item.text
  : item.kind === "image" && item.src && !item.src.startsWith("data:") ? item.src.split(/[\\/]/).pop()! : label(KIND[item.kind]);
export const layerIcon = (kind: AdornKind) => kind === "text" ? <Type size={14} aria-hidden="true" /> : kind === "smoke" ? <Cloud size={14} aria-hidden="true" />
  : kind === "icon" ? <Shapes size={14} aria-hidden="true" /> : <ImageIcon size={14} aria-hidden="true" />;

/**
 * Las propiedades de **un** elemento (texto, imagen, icono o humo), en grupos que se pliegan: contenido, transformar,
 * aspecto, sombra, contorno, fondo del texto y movimiento (Seba, 2026-12-05). Lo usa el inspector de colección y el
 * panel del adorno. Un editor de diseño necesita propiedades de diseño: nada de esto se simplifica.
 */
export function LayerGroups({ layer, onChange }: { layer: AdornLayer; onChange: (extra: Partial<AdornLayer>) => void }) {
  const { t } = useI18n();
  const swap = usePicturePicker(src => onChange({ src }));
  const cutout = useRemoveBackground();
  // The pictures that come with the app (collections/gallery.ts), by kind; only the kinds that have something.
  const kinds = GALLERY_LAYER_KINDS.filter(kind => galleryByKind(kind).length);
  const [kind, setKind] = useState<GalleryKind | undefined>(() => kinds.find(item => galleryByKind(item).some(picture => picture.ref === layer.src)) ?? kinds[0]);
  const sliders = (list: readonly Slider[]) => list.map(([key, label, min, max, step]) =>
    <GaPropSlider key={key} label={t(label)} min={min} max={max} step={step} value={layer[key]} onChange={value => onChange({ [key]: value })} />);
  const select = <T extends string>(label: TranslationKey, value: T, values: readonly T[], names: Record<T, TranslationKey>, set: (value: T) => void) =>
    <GaPropSelect label={t(label)} value={value} options={values.map(item => ({ value: item, label: t(names[item]) }))} onChange={set} />;
  const toggle = (label: TranslationKey, key: "flip" | "flipY" | "italic" | "underline" | "upper" | "fill") =>
    <GaPropToggle label={t(label)} checked={layer[key]} onChange={value => onChange({ [key]: value })} />;
  const color = (label: TranslationKey, key: "color" | "color2" | "shadowColor" | "strokeColor" | "boxColor") =>
    <GaPropColor label={t(label)} value={layer[key]} onChange={value => onChange({ [key]: value })} />;
  const one = (key: Num, label: TranslationKey, min: number, max: number, step: number) => sliders([[key, label, min, max, step]]);
  const isText = layer.kind === "text", isImage = layer.kind === "image", isIcon = layer.kind === "icon", isSmoke = layer.kind === "smoke";
  return <>
    {swap.input}{cutout.dialog}
    {!isSmoke ? <GaPropGroup title={t("adornGroupContent")}>
      {isText ? <>
        <GaPropText label={t("adornText")} value={layer.text ?? ""} onChange={text => onChange({ text })} />
        <GaPropSelect label={t("adornMarkInsert")} value="" options={[{ value: "", label: t("adornMarkPick") }, ...GAME_MARKS.map(mark => ({ value: mark, label: `${markText(mark)} · ${t(`adornMark_${mark}` as TranslationKey)}` }))]}
          onChange={mark => { if (mark) onChange({ text: `${layer.text ?? ""}${layer.text ? " " : ""}${markText(mark as GameMark)}` }); }} />
        <p className="ga-hint">{t("adornMarkHint")}</p>
        {select("adornFont", layer.font, ADORN_FONTS, FONT, font => onChange({ font }))}
        {one("weight", "adornWeight", 100, 900, 100)}
        {toggle("adornItalic", "italic")}{toggle("adornUnderline", "underline")}{toggle("adornUpper", "upper")}
        {select("adornAlign", layer.align, ADORN_ALIGNS, ALIGN, align => onChange({ align }))}
        {one("spacing", "adornSpacing", -20, 100, 1)}{one("leading", "adornLeading", .5, 3, .05)}
      </> : isIcon ? <>
        <GaPropSelect label={t("adornIcon")} value={layer.icon ?? "star"} options={ADORN_ICON_NAMES.map(name => ({ value: name, label: t(`adornIcon_${name}` as TranslationKey) }))} onChange={icon => onChange({ icon })} />
        {one("line", "adornLine", .25, 4, .05)}{toggle("adornFill", "fill")}
      </> : <>
        <GaPropRow label={t("colPropImage")}><button type="button" className="ga-prop-button" onClick={swap.pick}><ImageIcon size={14} aria-hidden="true" />{t("adornOwnFile")}</button></GaPropRow>
        <GaPropRow label={t("colGridPickButton")}><button type="button" className="ga-prop-button" onClick={swap.steamGrid}><ImageIcon size={14} aria-hidden="true" />{t("colGridPickTitle")}</button></GaPropRow>
        {layer.src ? <GaPropRow label={t("bgRemoveRow")}><button type="button" className="ga-prop-button" onClick={() => cutout.run(layer.src!, src => onChange({ src }))}><Eraser size={14} aria-hidden="true" />{t("bgRemoveAction")}</button></GaPropRow> : null}
        {kind ? <>
          <GaPropSelect label={t("adornGallery")} value={kind} options={kinds.map(item => ({ value: item, label: t(`adornGallery_${item}` as TranslationKey) }))} onChange={setKind} />
          <GaPropThumbs items={galleryByKind(kind).map(picture => ({ id: picture.ref, name: picture.name, url: picture.url }))} value={layer.src} onPick={src => onChange({ src })} />
        </> : null}
        {one("radius", "adornRadius", 0, 50, 1)}{one("fade", "adornFade", 0, 50, 1)}
      </>}
      {isText || isIcon ? color("adornColor", "color") : null}
      {isText ? <>{one("gradient", "adornGradient", 0, 1, .05)}{layer.gradient ? <>{color("adornColor2", "color2")}{one("angle", "adornAngle", 0, 360, 1)}</> : null}</> : null}
    </GaPropGroup> : null}
    <GaPropGroup title={t("adornGroupPlace")}>{sliders(PLACE)}</GaPropGroup>
    <GaPropGroup title={t("adornGroupTransform")} defaultOpen={false}>
      {sliders(TRANSFORM)}
      {isText ? null : toggle("adornFlip", "flip")}{isText ? null : toggle("adornFlipY", "flipY")}
    </GaPropGroup>
    <GaPropGroup title={t("adornGroupLook")} defaultOpen={false}>
      {select("adornBlend", layer.blend, ADORN_BLENDS, BLEND, blend => onChange({ blend }))}
      {sliders(LOOK)}
      {isImage || isSmoke ? <>
        {color("adornTintColor", "color")}
        {isImage ? one("tint", "adornTint", 0, 1, .05) : null}
      </> : null}
    </GaPropGroup>
    <GaPropGroup title={t("adornGroupAdjust")} defaultOpen={false}>{sliders(ADJUST)}</GaPropGroup>
    {!isSmoke ? <GaPropGroup title={t("adornGroupShadow")} defaultOpen={false}>
      {color("adornShadowColor", "shadowColor")}{sliders(SHADOW)}
    </GaPropGroup> : null}
    {isText || isImage ? <GaPropGroup title={t(isText ? "adornGroupStroke" : "adornGroupBorder")} defaultOpen={false}>
      {color("adornColor", "strokeColor")}{one("strokeWidth", "adornStrokeWidth", 0, 40, .5)}
    </GaPropGroup> : null}
    {isText ? <GaPropGroup title={t("adornGroupBox")} defaultOpen={false}>
      {color("adornColor", "boxColor")}{one("boxAlpha", "adornBoxAlpha", 0, 1, .05)}{one("boxPad", "adornBoxPad", 0, 20, .5)}{one("boxRadius", "adornRadius", 0, 50, 1)}
    </GaPropGroup> : null}
    <GaPropGroup title={t("adornGroupMotion")} defaultOpen={false}>
      {sliders(PARALLAX)}
      <p className="ga-hint">{t("adornParallaxHint")}</p>
      {select("adornMotion", layer.motion, ADORN_MOTIONS, MOTION, motion => onChange({ motion }))}
      <GaPropSlider label={t("adornTime")} min={.2} max={30} step={.2} value={layer.time} onChange={time => onChange({ time })} />
    </GaPropGroup>
  </>;
}

export default function AdornLayers({ adorn, selected, onSelect, onChange }: {
  adorn: Adorn; selected: string | null; onSelect: (id: string | null) => void; onChange: (next: Adorn) => void;
}) {
  const { t } = useI18n();
  const layer = adorn.layers.find(item => item.id === selected);
  const add = (made: AdornLayer) => { onChange({ ...adorn, layers: [...adorn.layers, made] }); onSelect(made.id); };
  const change = (extra: Partial<AdornLayer>) => onChange({ ...adorn, layers: adorn.layers.map(item => item.id === selected ? { ...item, ...extra } : item) });
  const addPicture = usePicturePicker(src => add(newLayer("image", { src })));
  const toggle = (id: string) => onChange({ ...adorn, layers: adorn.layers.map(item => item.id === id ? { ...item, hidden: !item.hidden } : item) });
  return <>
    {addPicture.input}
    {adorn.layers.length
      ? <GaLayerList showLabel={t("adornShown")} hideLabel={t("adornHidden")} onPick={onSelect} onToggle={toggle}
        rows={[...adorn.layers].sort((a, b) => b.depth - a.depth).map(item => ({ id: item.id, name: layerName(item, t), icon: layerIcon(item.kind), hidden: item.hidden, selected: item.id === selected }))} />
      : <span className="ga-hint">{t("adornEmpty")}</span>}
    <GaPropTools>
      <GaPropTool icon={<ImageIcon size={14} aria-hidden="true" />} label={t("adornImage")} onClick={addPicture.pick} />
      <GaPropTool icon={<ImageIcon size={14} aria-hidden="true" />} label={t("colGridPickButton")} onClick={addPicture.steamGrid} />
      <GaPropTool icon={<Type size={14} aria-hidden="true" />} label={t("adornText")} onClick={() => add(newLayer("text", { text: t("adornNewText"), depth: 70 }))} />
      <GaPropTool icon={<Shapes size={14} aria-hidden="true" />} label={t("adornIcon")} onClick={() => add(newLayer("icon", { depth: 70 }))} />
      <GaPropTool icon={<Cloud size={14} aria-hidden="true" />} label={t("adornSmoke")} onClick={() => add(newLayer("smoke", { depth: 60, y: 80 }))} />
      {layer ? <>
        <GaPropTool icon={<Copy size={14} aria-hidden="true" />} label={t("adornCopy")} onClick={() => add({ ...layer, id: newLayer(layer.kind).id, x: layer.x + 4 })} />
        <GaPropTool icon={<Trash2 size={14} aria-hidden="true" />} label={t("adornRemove")} onClick={() => { onChange({ ...adorn, layers: adorn.layers.filter(item => item.id !== layer.id) }); onSelect(null); }} />
      </> : null}
    </GaPropTools>
    {layer ? <LayerGroups layer={layer} onChange={change} /> : null}
  </>;
}
