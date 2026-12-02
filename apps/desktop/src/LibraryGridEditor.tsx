import { Check, RotateCcw } from "lucide-react";
import { GaButton } from "./components/ga/Buttons";
import GaFloat from "./components/ga/FloatPanel";
import { Field, Seg, Slider } from "./components/ga/SettingControls";
import { useI18n } from "./i18n";
import { GRID_GROUPS, GRID_PER_ROW_MAX, GRID_PER_ROW_MIN, libraryGrid, type GridPrefsStore } from "./libraryGridPrefs";
import { REVEAL_EFFECTS, REVEAL_SPEEDS, type RevealSpeed } from "./motion/cardReveal";

/**
 * El lápiz de la grilla de Jugar: un panel que flota (components/ga/FloatPanel.tsx) para cambiar cuántos juegos entran por
 * fila, con qué efecto y a qué velocidad se dibuja cada tarjeta y si los juegos se separan por categoría. Lo que se
 * toca vale al instante y se guarda en este equipo (libraryGridPrefs.ts); el panel deja ver la grilla para ver el cambio.
 */
/** `store`: de qué grilla son las preferencias (Jugar o la tienda); `groups`: si esa grilla se puede separar por categoría. */
export default function LibraryGridEditor({ autoColumns, onSave, onCancel, store = libraryGrid, groups = true }: { autoColumns: number; onSave: () => void; onCancel: () => void; store?: GridPrefsStore; groups?: boolean }) {
  const { t } = useI18n();
  const prefs = store.use();
  const setLibraryGridPrefs = store.set, resetLibraryGridPrefs = store.reset;
  const manual = prefs.perRow > 0;
  return <GaFloat id="library-grid" title={t("gridEditTitle")} lead={t(groups ? "gridEditLead" : "gridEditLeadShop")} onClose={onCancel}
    foot={<>
      <GaButton icon={<RotateCcw size={16} aria-hidden="true" />} aria-label={t("gridEditReset")} title={t("gridEditReset")} onClick={resetLibraryGridPrefs} />
      <GaButton onClick={onCancel}>{t("editCancel")}</GaButton>
      <GaButton variant="primary" icon={<Check size={16} aria-hidden="true" />} onClick={onSave}>{t("editSave")}</GaButton>
    </>}>
    <Field label={t("gridPerRow")} wide>
      <Seg label={t("gridPerRow")} value={manual ? "manual" : "auto"} options={[["auto", t("gridPerRowAuto")], ["manual", t("gridPerRowManual")]]}
        onChange={mode => setLibraryGridPrefs({ perRow: mode === "auto" ? 0 : Math.min(GRID_PER_ROW_MAX, Math.max(GRID_PER_ROW_MIN, autoColumns)) })} />
      <Slider id="ga-grid-per-row" label={t("gridPerRowCount")} value={manual ? prefs.perRow : autoColumns} min={GRID_PER_ROW_MIN} max={GRID_PER_ROW_MAX} step={1}
        disabled={!manual} onChange={perRow => setLibraryGridPrefs({ perRow })} />
    </Field>
    <Field label={t("gridEffect")} wide>
      <Seg label={t("gridEffect")} value={prefs.effect} options={REVEAL_EFFECTS.map(effect => [effect, t(`gridEffect_${effect}`)])} onChange={effect => setLibraryGridPrefs({ effect })} />
    </Field>
    <Field label={t("gridSpeed")} wide>
      <Seg label={t("gridSpeed")} value={prefs.speed} options={(Object.keys(REVEAL_SPEEDS) as RevealSpeed[]).map(speed => [speed, t(`gridSpeed_${speed}`)])} onChange={speed => setLibraryGridPrefs({ speed })} />
    </Field>
    {groups ? <Field label={t("gridGroup")} wide>
      <Seg label={t("gridGroup")} value={prefs.group} options={GRID_GROUPS.map(group => [group, t(`gridGroup_${group}`)])} onChange={group => setLibraryGridPrefs({ group })} />
    </Field> : null}
  </GaFloat>;
}
