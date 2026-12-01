import { Cloud, Copy, Image as ImageIcon, Trash2, Type } from "lucide-react";
import GaFloat from "../components/ga/FloatPanel";
import { useI18n } from "../i18n";
import type { TranslationKey } from "../i18n";
import "../collections/collection-editor.css";
import { ADORN_BLENDS, ADORN_MOTIONS, newLayer, type Adorn, type AdornBlend, type AdornKind, type AdornLayer, type AdornMotion } from "./adorn";
import { usePicturePicker } from "./PictureField";

const KIND: Record<AdornKind, TranslationKey> = { image: "adornImage", text: "adornText", smoke: "adornSmoke" };
const BLEND: Record<AdornBlend, TranslationKey> = {
  normal: "adornBlendNormal", screen: "adornBlendScreen", multiply: "adornBlendMultiply", overlay: "adornBlendOverlay",
  "soft-light": "adornBlendSoft", lighten: "adornBlendLighten", "color-dodge": "adornBlendDodge",
};
const MOTION: Record<AdornMotion, TranslationKey> = {
  none: "adornMotionNone", float: "adornMotionFloat", sway: "adornMotionSway", spin: "adornMotionSpin", "spin-back": "adornMotionSpinBack",
};
const SLIDERS = [
  ["x", "adornX", -20, 120, .5], ["y", "adornY", -20, 120, .5], ["size", "adornSize", 2, 200, 1], ["depth", "adornDepth", 0, 100, 1],
  ["opacity", "adornOpacity", 0, 1, .05], ["blur", "adornBlur", 0, 20, .5], ["tint", "adornTint", 0, 1, .05], ["time", "adornTime", .2, 30, .2],
] as const;

/**
 * El panel del adorno: la lista de elementos (de cerca a lejos) y los controles del elegido. Todo se ve al instante en
 * el escenario, donde además cada elemento se arrastra con el mouse.
 */
export default function AdornEditor({ title, adorn, selected, error, onSelect, onChange, onClose }: {
  title: string; adorn: Adorn; selected: string | null; error?: string;
  onSelect: (id: string | null) => void; onChange: (next: Adorn) => void; onClose: () => void;
}) {
  const { t } = useI18n();
  const layer = adorn.layers.find(item => item.id === selected);
  const add = (made: AdornLayer) => { onChange({ ...adorn, layers: [...adorn.layers, made] }); onSelect(made.id); };
  const change = (extra: Partial<AdornLayer>) => onChange({ ...adorn, layers: adorn.layers.map(item => item.id === selected ? { ...item, ...extra } : item) });
  const addPicture = usePicturePicker(src => add(newLayer("image", { src })));
  const swapPicture = usePicturePicker(src => change({ src }));
  const name = (item: AdornLayer) => item.kind === "text" && item.text ? item.text
    : item.kind === "image" && item.src && !item.src.startsWith("data:") ? item.src.split(/[\\/]/).pop()! : t(KIND[item.kind]);

  return <GaFloat id="adorn-editor" title={title} lead={t("adornLead")} onClose={onClose}>
    {addPicture.input}{swapPicture.input}
    <div className="ga-col-edit-choices">
      <button type="button" className="ga-col-edit-choice" onClick={addPicture.pick}><ImageIcon size={14} aria-hidden="true" />{t("adornImage")}</button>
      <button type="button" className="ga-col-edit-choice" onClick={() => add(newLayer("text", { text: t("adornNewText"), depth: 70 }))}><Type size={14} aria-hidden="true" />{t("adornText")}</button>
      <button type="button" className="ga-col-edit-choice" onClick={() => add(newLayer("smoke", { depth: 60, y: 80 }))}><Cloud size={14} aria-hidden="true" />{t("adornSmoke")}</button>
    </div>

    {adorn.layers.length ? <ul className="ga-adorn-list">
      {[...adorn.layers].sort((a, b) => b.depth - a.depth).map(item => <li key={item.id}>
        <button type="button" className="ga-col-edit-choice" aria-pressed={item.id === selected} onClick={() => onSelect(item.id)}>{name(item)}</button>
      </li>)}
    </ul> : <span className="ga-hint">{t("adornEmpty")}</span>}

    {layer ? <>
      <div className="ga-col-edit-choices">
        {layer.kind === "image" ? <>
          <button type="button" className="ga-col-edit-choice" onClick={swapPicture.pick}>{t("colEditArtChange")}</button>
          <button type="button" className="ga-col-edit-choice" aria-pressed={layer.flip} onClick={() => change({ flip: !layer.flip })}>{t("adornFlip")}</button>
        </> : null}
        <button type="button" className="ga-col-edit-choice" aria-label={t("adornCopy")} onClick={() => add({ ...layer, id: newLayer(layer.kind).id, x: layer.x + 4 })}><Copy size={14} aria-hidden="true" /></button>
        <button type="button" className="ga-col-edit-choice" aria-label={t("adornRemove")} onClick={() => { onChange({ ...adorn, layers: adorn.layers.filter(item => item.id !== layer.id) }); onSelect(null); }}><Trash2 size={14} aria-hidden="true" /></button>
      </div>
      <div className="ga-adorn-fields">
        {layer.kind === "text" ? <label className="ga-path-control ga-adorn-wide"><span>{t("adornText")}</span>
          <textarea rows={2} maxLength={200} value={layer.text ?? ""} onChange={event => change({ text: event.target.value })} />
        </label> : null}
        <label className="ga-path-control"><span>{t("adornMotion")}</span>
          <select value={layer.motion} onChange={event => change({ motion: event.target.value as AdornMotion })}>
            {ADORN_MOTIONS.map(value => <option key={value} value={value}>{t(MOTION[value])}</option>)}
          </select>
        </label>
        <label className="ga-path-control"><span>{t("adornBlend")}</span>
          <select value={layer.blend} onChange={event => change({ blend: event.target.value as AdornBlend })}>
            {ADORN_BLENDS.map(value => <option key={value} value={value}>{t(BLEND[value])}</option>)}
          </select>
        </label>
        <label className="ga-path-control"><span>{t("adornColor")}</span>
          <input type="color" value={layer.color} onChange={event => change({ color: event.target.value, ...(layer.kind === "image" && !layer.tint ? { tint: .5 } : {}) })} />
        </label>
        {SLIDERS.filter(([key]) => key !== "tint" || layer.kind === "image").map(([key, label, min, max, step]) => <label key={key} className="ga-path-control">
          <span>{t(label)}</span>
          <input type="range" min={min} max={max} step={step} value={layer[key]} onChange={event => change({ [key]: Number(event.target.value) })} />
        </label>)}
      </div>
    </> : null}

    <div className="ga-adorn-fields">
      <label className="ga-path-control"><span>{t("adornFocus")}</span>
        <input type="range" min={0} max={20} step={1} value={adorn.focus} onChange={event => onChange({ ...adorn, focus: Number(event.target.value) })} />
      </label>
      <label className="ga-path-control"><span>{t("adornFocusDepth")}</span>
        <input type="range" min={0} max={100} step={1} value={adorn.focusDepth} onChange={event => onChange({ ...adorn, focusDepth: Number(event.target.value) })} />
      </label>
    </div>
    {error ? <p className="ga-status is-error" role="alert">{error}</p> : null}
  </GaFloat>;
}
