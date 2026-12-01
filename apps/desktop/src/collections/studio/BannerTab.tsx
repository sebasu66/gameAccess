import { RotateCcw, Trash2 } from "lucide-react";
import { ADORN_MOTIONS, newLayer, type AdornLayer, type AdornMotion } from "../../adorn/adorn";
import { GaButton } from "../../components/ga/Buttons";
import { Slider } from "../../components/ga/SettingControls";
import { GaSwitch } from "../../components/ga/Switch";
import { useI18n, type TranslationKey } from "../../i18n";
import { defaultSmoke, DEFAULT_TEMPLATE } from "../templates";
import type { Design } from "./CollectionStudio";
import PictureChoices from "./PictureChoices";

/** La capa que hace de fondo del banner; todas las demás imágenes son primer plano. */
const BACKGROUND = "fondo";
const MOTION: Record<AdornMotion, TranslationKey> = {
  none: "adornMotionNone", float: "adornMotionFloat", sway: "adornMotionSway", spin: "adornMotionSpin", "spin-back": "adornMotionSpinBack",
};
const SLIDERS = [["x", "adornX", -20, 120, .5], ["y", "adornY", -20, 120, .5], ["size", "adornSize", 2, 200, .5], ["depth", "adornDepth", 0, 100, 1]] as const;

/** El banner: un fondo, recortes en primer plano, cada uno a su profundidad, el humo y el parallax. */
export default function BannerTab({ design, selected, onSelect, onChange }: {
  design: Design; selected: string | null; onSelect: (id: string | null) => void; onChange: (next: Partial<Design>) => void;
}) {
  const { t } = useI18n();
  const banner = design.banner;
  const setup = design.race.setup ?? {};
  const save = (next: Partial<Design["banner"]>) => onChange({ banner: { ...banner, ...next } });
  const background = banner.layers.find(item => item.id === BACKGROUND);
  const cutouts = banner.layers.filter(item => item.kind === "image" && item.id !== BACKGROUND);
  const chosen = cutouts.find(item => item.id === selected);
  const change = (extra: Partial<AdornLayer>) => save({ layers: banner.layers.map(item => item.id === selected ? { ...item, ...extra } : item) });
  const setBackground = (src: string | undefined) => {
    const rest = banner.layers.filter(item => item.id !== BACKGROUND);
    const made = src ? [background ? { ...background, src } : newLayer("image", { id: BACKGROUND, src, size: 104, depth: 10, motion: "none" })] : [];
    save({ layers: [...made, ...rest] });
  };
  const addCutout = (src: string | undefined) => {
    if (!src) return;
    const made = newLayer("image", { src, size: 30, depth: 70, motion: "none" });
    save({ layers: [...banner.layers, made] });
    onSelect(made.id);
  };
  const smoke = banner.smoke ?? 1;
  const parallax = banner.parallax ?? 1;
  const hasSmoke = banner.layers.some(item => item.kind === "smoke");
  const setSmoke = (amount: number) => save({ smoke: amount, layers: amount && !hasSmoke ? [...banner.layers, ...defaultSmoke()] : banner.layers });

  return <>
    <div className="ga-actions">
      <GaButton icon={<RotateCcw size={16} aria-hidden="true" />} onClick={() => { save(DEFAULT_TEMPLATE.banner); onSelect(null); }}>{t("studioDesignReset")}</GaButton>
    </div>
    <label className="ga-path-control">
      <span>{t("studioTitleField")}</span>
      <input type="text" maxLength={60} value={setup.title ?? ""} placeholder={design.name}
        onChange={event => onChange({ race: { ...design.race, setup: { ...setup, title: event.target.value || undefined } } })} />
    </label>
    <GaSwitch label={t("studioEmblem")} checked={setup.emblem !== false}
      onChange={emblem => onChange({ race: { ...design.race, setup: { ...setup, emblem } } })} />

    <PictureChoices label={t("studioBackground")} set={DEFAULT_TEMPLATE.gallery} kind="fondos" value={background?.src}
      none={{ label: t("studioNone"), pressed: !background }} onPick={setBackground} />
    <PictureChoices label={t("studioAddCutout")} set={DEFAULT_TEMPLATE.gallery} kind="recortes" onPick={addCutout} />

    <div className="ga-col-edit-group" role="group" aria-label={t("studioForeground")}>
      <span className="ga-col-edit-head">{t("studioForeground")}</span>
      {cutouts.length ? <div className="ga-col-edit-choices">
        {cutouts.map((item, index) => <button key={item.id} type="button" className="ga-col-edit-choice" aria-pressed={item.id === selected}
          onClick={() => onSelect(item.id)}>{index + 1} · {item.src?.startsWith("data:") ? t("adornImage") : item.src?.split(/[\\/]/).pop()}</button>)}
      </div> : <p className="ga-hint">{t("studioNoCutouts")}</p>}
    </div>

    {chosen ? <div className="ga-stack">
      {SLIDERS.map(([key, label, min, max, step]) => <Slider key={key} id={`studio-${key}`} label={t(label)} value={chosen[key]} min={min} max={max} step={step}
        onChange={value => change({ [key]: value })} />)}
      <label className="ga-path-control"><span>{t("adornMotion")}</span>
        <select value={chosen.motion} onChange={event => change({ motion: event.target.value as AdornMotion })}>
          {ADORN_MOTIONS.map(value => <option key={value} value={value}>{t(MOTION[value])}</option>)}
        </select>
      </label>
      {chosen.motion !== "none" ? <Slider id="studio-time" label={t("adornTime")} value={chosen.time} min={.2} max={30} step={.1} unit=" s" onChange={time => change({ time })} /> : null}
      <GaSwitch label={t("adornFlip")} checked={chosen.flip} onChange={flip => change({ flip })} />
      <div className="ga-actions">
        <GaButton variant="danger" icon={<Trash2 size={16} aria-hidden="true" />}
          onClick={() => { save({ layers: banner.layers.filter(item => item.id !== chosen.id) }); onSelect(null); }}>{t("adornRemove")}</GaButton>
      </div>
    </div> : null}

    <GaSwitch label={t("studioSmoke")} checked={smoke > 0 && hasSmoke} onChange={on => setSmoke(on ? 1 : 0)} />
    {smoke > 0 && hasSmoke ? <Slider id="studio-smoke" label={t("studioSmokeAmount")} value={smoke} min={.1} max={1.5} step={.1} onChange={setSmoke} /> : null}
    <GaSwitch label={t("studioParallax")} checked={parallax > 0} onChange={on => save({ parallax: on ? 1 : 0 })} />
    {parallax > 0 ? <Slider id="studio-parallax" label={t("studioParallaxAmount")} value={parallax} min={.1} max={2} step={.1} onChange={value => save({ parallax: value })} /> : null}
    <Slider id="studio-focus" label={t("adornFocus")} value={banner.focus} min={0} max={20} step={1} onChange={focus => save({ focus })} />
  </>;
}
