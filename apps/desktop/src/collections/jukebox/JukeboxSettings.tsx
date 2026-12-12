import { GaPropSelect } from "../../components/ga/Props";
import { useI18n } from "../../i18n";
import { EFFECTS, useJukeboxEffect } from "./jukeboxEffects";

const EFFECT_NAME = { circle: "colJukeEffectCircle", fade: "colJukeEffectFade", cubes: "colJukeEffectCubes", paint: "colJukeEffectPaint", wipe: "colJukeEffectWipe" } as const;

/** Lo propio de la rocola en los ajustes de la colección (el lápiz): cómo aparece la imagen de cada juego. */
export default function JukeboxSettings() {
  const { t } = useI18n();
  const [effect, choose] = useJukeboxEffect();
  return <GaPropSelect label={t("colJukeEffect")} value={effect} onChange={choose} options={EFFECTS.map(value => ({ value, label: t(EFFECT_NAME[value]) }))} />;
}
