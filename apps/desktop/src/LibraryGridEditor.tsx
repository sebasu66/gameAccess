import { useState } from "react";
import { Check, LayoutGrid, RotateCcw, Sparkles } from "lucide-react";
import { GaButton } from "./components/ga/Buttons";
import GaInspector from "./components/ga/Inspector";
import { GaPropGroup, GaPropSelect, GaPropSlider } from "./components/ga/Props";
import { useI18n } from "./i18n";
import { CARD_SIZES } from "./gridFit";
import { GRID_GROUPS, GRID_PER_ROW_MAX, GRID_PER_ROW_MIN, libraryGrid, type GridPrefsStore } from "./libraryGridPrefs";
import { REVEAL_EFFECTS, REVEAL_SPEEDS, type RevealSpeed } from "./motion/cardReveal";

/**
 * El lápiz de la grilla de Jugar: la ventana del lápiz (components/ga/Inspector.tsx) para cambiar cuántos juegos entran por
 * fila, con qué efecto y a qué velocidad se dibuja cada tarjeta y si los juegos se separan por categoría. Lo que se
 * toca vale al instante y se guarda en este equipo (libraryGridPrefs.ts); el panel deja ver la grilla para ver el cambio.
 */
/** `store`: de qué grilla son las preferencias (Jugar o la tienda); `groups`: si esa grilla se puede separar por categoría. */
export default function LibraryGridEditor({ autoColumns, onSave, onCancel, store = libraryGrid, groups = true, sizes = false }: { /** The shop picks a card size instead of the games per row. */ sizes?: boolean; autoColumns: number; onSave: () => void; onCancel: () => void; store?: GridPrefsStore; groups?: boolean }) {
  const { t } = useI18n();
  const prefs = store.use();
  const setLibraryGridPrefs = store.set, resetLibraryGridPrefs = store.reset;
  const manual = prefs.perRow > 0;
  const [part, setPart] = useState("grid");
  const nodes = [{ id: "grid", label: t("gridPart"), icon: <LayoutGrid size={14} aria-hidden="true" />, children: [{ id: "cards", label: t("gridPartCards"), icon: <Sparkles size={14} aria-hidden="true" /> }] }];
  return <GaInspector id="library-grid" noClose nodes={nodes} selected={part} onSelect={setPart} lead={t(groups ? "gridEditLead" : "gridEditLeadShop")} onClose={onCancel}
    foot={<>
      <GaButton icon={<RotateCcw size={16} aria-hidden="true" />} aria-label={t("gridEditReset")} title={t("gridEditReset")} onClick={resetLibraryGridPrefs} />
      <GaButton onClick={onCancel}>{t("editCancel")}</GaButton>
      <GaButton variant="primary" icon={<Check size={16} aria-hidden="true" />} onClick={onSave}>{t("editSave")}</GaButton>
    </>}>
    {part === "grid" ? <GaPropGroup key="grid" title={t(sizes ? "gridSize" : "gridPerRow")}>
      {sizes ? <GaPropSelect label={t("gridSize")} value={prefs.size} options={CARD_SIZES.map(size => ({ value: size, label: t(`gridSize_${size}`) }))} onChange={size => setLibraryGridPrefs({ size })} /> : <><GaPropSelect label={t("gridPerRow")} value={manual ? "manual" : "auto"} options={[{ value: "auto", label: t("gridPerRowAuto") }, { value: "manual", label: t("gridPerRowManual") }]}
        onChange={mode => setLibraryGridPrefs({ perRow: mode === "auto" ? 0 : Math.min(GRID_PER_ROW_MAX, Math.max(GRID_PER_ROW_MIN, autoColumns)) })} />
      {manual ? <GaPropSlider label={t("gridPerRowCount")} value={prefs.perRow} min={GRID_PER_ROW_MIN} max={GRID_PER_ROW_MAX} step={1} onChange={perRow => setLibraryGridPrefs({ perRow })} /> : null}</>}
      {groups ? <GaPropSelect label={t("gridGroup")} value={prefs.group} options={GRID_GROUPS.map(group => ({ value: group, label: t(`gridGroup_${group}`) }))} onChange={group => setLibraryGridPrefs({ group })} /> : null}
    </GaPropGroup> : <GaPropGroup key="cards" title={t("gridEffect")}>
      <GaPropSelect label={t("gridEffect")} value={prefs.effect} options={REVEAL_EFFECTS.map(effect => ({ value: effect, label: t(`gridEffect_${effect}`) }))} onChange={effect => setLibraryGridPrefs({ effect })} />
      <GaPropSelect label={t("gridSpeed")} value={prefs.speed} options={(Object.keys(REVEAL_SPEEDS) as RevealSpeed[]).map(speed => ({ value: speed, label: t(`gridSpeed_${speed}`) }))} onChange={speed => setLibraryGridPrefs({ speed })} />
    </GaPropGroup>}
  </GaInspector>;
}
