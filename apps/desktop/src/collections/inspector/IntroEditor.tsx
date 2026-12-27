import { Play, Plus, Trash2 } from "lucide-react";
import { GaPropGroup, GaPropSelect, GaPropSlider, GaPropTool, GaPropTools } from "../../components/ga/Props";
import { useI18n, type TranslationKey } from "../../i18n";
import type { MosaicSettings } from "../collections";
import { INTRO_EASES, INTRO_EFFECTS, INTRO_MAX_STEPS, INTRO_PARTS, newIntroStep, replayIntro, type IntroStep } from "../intro";

/**
 * «Entrada»: the timeline that plays when the collection's page opens (collections/intro.ts). Each step animates a part or an
 * element, starting at its own second; steps that overlap in time run together. The AI writes the same list in the design's `mosaic.intro`.
 */
export default function IntroEditor({ mosaic, onChange }: { mosaic: MosaicSettings; onChange: (next: MosaicSettings) => void }) {
  const { t } = useI18n();
  const steps = mosaic.intro ?? [];
  const targets = [
    ...INTRO_PARTS.map(part => ({ value: part as string, label: t(`colIntroTarget_${part}` as TranslationKey) })),
    ...(["banner", "left", "right"] as const).flatMap(part => mosaic[part].adorn.layers.map(layer => ({ value: `${part}:${layer.id}`, label: `${t(`colIntroTarget_${part}` as TranslationKey)} › ${layer.kind === "text" && layer.text ? layer.text : layer.id}` }))),
  ];
  const save = (next: IntroStep[]) => onChange({ ...mosaic, intro: next.length ? next : undefined });
  const change = (id: string, patch: Partial<IntroStep>) => save(steps.map(step => step.id === id ? { ...step, ...patch } : step));
  const lastEnd = steps.reduce((end, step) => Math.max(end, step.start + step.duration), 0);
  return <GaPropGroup title={t("colIntroTitle")}>
    <p className="ga-hint">{t("colIntroHint")}</p>
    {steps.map((step, index) => <div key={step.id} className="ga-insp-section">
      <strong className="ga-label">{t("colIntroStep", { n: index + 1 })}</strong>
      <GaPropSelect label={t("colIntroTarget")} value={step.target} options={targets.some(item => item.value === step.target) ? targets : [...targets, { value: step.target, label: step.target }]} onChange={target => change(step.id, { target })} />
      <GaPropSelect label={t("colIntroEffect")} value={step.effect} options={INTRO_EFFECTS.map(value => ({ value, label: t(`colIntroEffect_${value}` as TranslationKey) }))} onChange={effect => change(step.id, { effect })} />
      <GaPropSlider label={t("colIntroStart")} min={0} max={20} step={.1} value={step.start} onChange={start => change(step.id, { start })} />
      <GaPropSlider label={t("colIntroDuration")} min={.1} max={10} step={.1} value={step.duration} onChange={duration => change(step.id, { duration })} />
      {step.effect.startsWith("slide") ? <GaPropSlider label={t("colIntroDistance")} min={0} max={60} step={1} value={step.distance} onChange={distance => change(step.id, { distance })} /> : null}
      <GaPropSelect label={t("colIntroEase")} value={step.ease} options={INTRO_EASES.map(value => ({ value, label: t(`colIntroEase_${value}` as TranslationKey) }))} onChange={ease => change(step.id, { ease })} />
      <GaPropTools><GaPropTool icon={<Trash2 size={14} aria-hidden="true" />} label={t("adornRemove")} onClick={() => save(steps.filter(item => item.id !== step.id))} /></GaPropTools>
    </div>)}
    {steps.length ? <p className="ga-hint">{t("colIntroLength", { s: lastEnd.toFixed(1) })}</p> : null}
    <GaPropTools>
      <GaPropTool icon={<Plus size={14} aria-hidden="true" />} label={t("colIntroAdd")} onClick={() => { if (steps.length < INTRO_MAX_STEPS) save([...steps, newIntroStep("banner", { start: Math.round(lastEnd * 10) / 10 })]); }} />
      {steps.length ? <GaPropTool icon={<Play size={14} aria-hidden="true" />} label={t("colIntroPlay")} onClick={replayIntro} /> : null}
    </GaPropTools>
  </GaPropGroup>;
}
