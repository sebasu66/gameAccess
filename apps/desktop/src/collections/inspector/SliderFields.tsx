import { useState } from "react";
import { GaPropColor, GaPropGroup, GaPropSelect, GaPropSlider, GaPropToggle } from "../../components/ga/Props";
import { useI18n, type TranslationKey } from "../../i18n";
import type { CatalogGame } from "../../types";
import { MIN_FIT_SCALE, SLIDER_ARTS, SLIDER_BACKS, SLIDER_PARTS, SLIDER_PLACES, SLIDER_TEXTURES, SLIDER_TRANSITIONS, type SliderFit, type SliderFits, type SliderSettings } from "../slider";

const ALL = "all";
const LABEL: Record<(typeof SLIDER_PARTS)[number], TranslationKey> = { logo: "colSliderLogo", icon: "colSliderIcon", text: "colSliderText", buttons: "colSliderButtons" };

/** The settings of the slider of games (collections/slider.ts), the same the JSON design carries in `mosaic.grid.slider`: the grid, the open game, the container's background and each game's picture. */
export default function SliderFields({ slider, games, onChange }: { slider: SliderSettings; games: readonly CatalogGame[]; onChange: (next: SliderSettings) => void }) {
  const { t } = useI18n();
  const set = (patch: Partial<SliderSettings>) => onChange({ ...slider, ...patch });
  const key = (prefix: string, value: string) => t(`${prefix}_${value}` as TranslationKey);
  const back = slider.back;
  const setBack = (patch: Partial<SliderSettings["back"]>) => set({ back: { ...back, ...patch } });
  return <>
    <GaPropSelect label={t("colSliderArt")} value={slider.art} onChange={art => set({ art })} options={SLIDER_ARTS.map(value => ({ value, label: t(value === "wide" ? "colSliderArtWide" : "colSliderArtCover") }))} />
    <GaPropSlider label={t("colSliderCount")} min={2} max={10} step={1} value={slider.count} onChange={count => set({ count })} />
    <GaPropSlider label={t("colSliderHeight")} min={30} max={100} step={1} value={slider.height} onChange={height => set({ height })} />
    <GaPropSlider label={t("colSliderSlant")} min={-30} max={30} step={1} value={slider.slant} onChange={slant => set({ slant })} />
    <GaPropSlider label={t("colSliderOpen")} min={1} max={10} step={.1} value={slider.open} onChange={open => set({ open })} />
    <GaPropSlider label={t("colSliderGap")} min={0} max={8} step={.1} value={slider.gap} onChange={gap => set({ gap })} />
    <GaPropSelect label={t("colSliderTransition")} value={slider.transition} onChange={transition => set({ transition })} options={SLIDER_TRANSITIONS.map(value => ({ value, label: key("colSliderTransition", value) }))} />
    <GaPropToggle label={t("colSliderLabels")} checked={slider.labels} onChange={labels => set({ labels })} />
    <GaPropToggle label={t("colSliderParallax")} checked={slider.parallax} onChange={parallax => set({ parallax })} />

    <GaPropGroup title={t("colSliderOpenGroup")}>
      {SLIDER_PARTS.map(name => <div key={name}>
        <GaPropToggle label={t(LABEL[name])} checked={slider[name].show} onChange={show => set({ [name]: { ...slider[name], show } })} />
        {slider[name].show ? <GaPropSelect label={t("colSliderAt")} value={slider[name].at} onChange={at => set({ [name]: { ...slider[name], at } })} options={SLIDER_PLACES.map(value => ({ value, label: key("colSliderAt", value) }))} /> : null}
      </div>)}
    </GaPropGroup>

    <GaPropGroup title={t("colSliderBackGroup")}>
      <GaPropSelect label={t("colSliderBackKind")} value={back.kind} onChange={kind => setBack({ kind })} options={SLIDER_BACKS.map(value => ({ value, label: key("colSliderBack", value) }))} />
      {back.kind === "texture" ? <GaPropSelect label={t("colSliderTexture")} value={back.texture} onChange={texture => setBack({ texture })} options={SLIDER_TEXTURES.map(value => ({ value, label: key("colSliderTexture", value) }))} /> : null}
      {back.kind === "texture" || back.kind === "gradient" || back.kind === "game" ? <GaPropColor label={t("colSliderBackColor")} value={back.color} onChange={color => setBack({ color })} /> : null}
      {back.kind === "texture" || back.kind === "gradient" || back.kind === "game" ? <GaPropColor label={t("colSliderBackColor2")} value={back.color2} onChange={color2 => setBack({ color2 })} /> : null}
      {back.kind === "gradient" || back.kind === "game" ? <GaPropSlider label={t("colSliderBackAngle")} min={0} max={360} step={5} value={back.angle} onChange={angle => setBack({ angle })} /> : null}
      {back.kind === "texture" || back.kind === "reflect" ? <GaPropSlider label={t("colSliderBackStrength")} min={0} max={100} step={5} value={back.strength} onChange={strength => setBack({ strength })} /> : null}
    </GaPropGroup>

    <FitFields slider={slider} games={games} onChange={onChange} />
  </>;
}

/** Scale and position of the picture, closed and open: for every game, or for one that needs its own. */
function FitFields({ slider, games, onChange }: { slider: SliderSettings; games: readonly CatalogGame[]; onChange: (next: SliderSettings) => void }) {
  const { t } = useI18n();
  const [target, setTarget] = useState<string>(ALL);
  const own = target === ALL ? undefined : slider.fits[target];
  const read = (state: keyof SliderFits): SliderFit => (own?.[state] ?? slider.fit[state]);
  const write = (state: keyof SliderFits, patch: Partial<SliderFit>) => {
    const next = { ...read(state), ...patch };
    if (target === ALL) return onChange({ ...slider, fit: { ...slider.fit, [state]: next } });
    onChange({ ...slider, fits: { ...slider.fits, [target]: { ...own, [state]: next } } });
  };
  const reset = () => { const { [target]: _gone, ...rest } = slider.fits; onChange({ ...slider, fits: rest }); };
  const done = games.filter(game => game.app_id != null);
  const keyOf = (game: CatalogGame) => String(game.app_id);
  return <GaPropGroup title={t("colSliderFitGroup")}>
    <GaPropSelect label={t("colSliderFitGame")} value={target} onChange={setTarget}
      options={[{ value: ALL, label: t("colSliderFitAll") }, ...done.map(game => ({ value: keyOf(game), label: `${game.name}${slider.fits[keyOf(game)] ? " ●" : ""}` }))]} />
    {target !== ALL ? <p className="ga-hint">{t(own ? "colSliderFitOwn" : "colSliderFitShared")}</p> : null}
    {(["closed", "open"] as const).map(state => <div key={state}>
      <p className="ga-label">{t(state === "closed" ? "colSliderFitClosed" : "colSliderFitOpen")}</p>
      <GaPropSlider label={t("colSliderFitX")} min={0} max={100} step={1} value={read(state).x} onChange={x => write(state, { x })} />
      <GaPropSlider label={t("colSliderFitY")} min={0} max={100} step={1} value={read(state).y} onChange={y => write(state, { y })} />
      <GaPropSlider label={t("colSliderFitScale")} min={MIN_FIT_SCALE} max={4} step={.05} value={read(state).scale} onChange={scale => write(state, { scale })} />
    </div>)}
    {target !== ALL && own ? <button type="button" className="ga-prop-tool" onClick={reset}>{t("colSliderFitReset")}</button> : null}
  </GaPropGroup>;
}
