import { Seg } from "../../components/ga/SettingControls";
import { GaSwitch } from "../../components/ga/Switch";
import { useI18n, type TranslationKey } from "../../i18n";
import { RACE_HEIGHTS, RACE_SLANTS, type RaceHeight, type RaceSetup, type RaceSlant, type RaceSwitch, type RaceTemplate } from "../raceTemplate";

export interface Design { name: string; race: RaceTemplate }

const SLANT: Record<RaceSlant, TranslationKey> = { straight: "studioSlantStraight", soft: "studioSlantSoft", normal: "studioNormal", strong: "studioSlantStrong" };
const HEIGHT: Record<RaceHeight, TranslationKey> = { low: "studioHeightLow", normal: "studioNormal", tall: "studioHeightTall" };
const SWITCHES: ReadonlyArray<[Exclude<RaceSwitch, "emblem">, TranslationKey]> = [
  ["numbers", "studioNumbers"], ["store", "studioStore"], ["text", "studioTexts"], ["reflect", "studioReflect"], ["parallax", "studioStripeParallax"],
];

/** Los ajustes de la vista: el nombre, la forma de las franjas, el alto del banner y lo que se muestra. */
export default function ViewTab({ design, onChange }: { design: Design; onChange: (next: Partial<Design>) => void }) {
  const { t } = useI18n();
  const setup = design.race.setup ?? {};
  const save = (next: RaceSetup) => onChange({ race: { ...design.race, setup: { ...setup, ...next } } });
  return <>
    <label className="ga-path-control">
      <span>{t("colWizNameLabel")}</span>
      <input type="text" maxLength={60} value={design.name} onChange={event => onChange({ name: event.target.value })} />
    </label>
    <div className="ga-col-edit-group">
      <span className="ga-col-edit-head">{t("studioSlant")}</span>
      <Seg<RaceSlant> label={t("studioSlant")} value={setup.slant ?? "normal"} onChange={slant => save({ slant })}
        options={RACE_SLANTS.map(value => [value, t(SLANT[value])])} />
    </div>
    <div className="ga-col-edit-group">
      <span className="ga-col-edit-head">{t("studioHeight")}</span>
      <Seg<RaceHeight> label={t("studioHeight")} value={setup.height ?? "normal"} onChange={height => save({ height })}
        options={RACE_HEIGHTS.map(value => [value, t(HEIGHT[value])])} />
    </div>
    {SWITCHES.map(([key, label]) => <GaSwitch key={key} label={t(label)} checked={setup[key] !== false} onChange={on => save({ [key]: on })} />)}
  </>;
}
