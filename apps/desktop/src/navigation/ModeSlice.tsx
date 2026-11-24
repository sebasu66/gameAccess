import { ChevronLeft } from "lucide-react";
import { usePlus } from "../kidMode";
import { useI18n } from "../i18n";
import { NAVIGATION, type NavigationModeId } from "./navigationTree";
import { selectNavigationTab, tabReady, useSectionTab } from "./navigationSelection";
import { planLocked } from "./planLocks";
import { PlanLock } from "./pieces";
import { SCENE_SECTION_ICONS } from "./sceneSectionIcons";
import { showSlices, sliceNumber } from "./sliceNav";

/**
 * La tira ya abierta, en la columna 1 (vault/Navegación por tiras.md §3.3–§3.4).
 *
 * Los dos niveles viven acá adentro, no en una capa aparte: `GaSmoke` es un diálogo modal y no es un medio de
 * navegación (§4, Seba 2026-11-20).
 *   - Nivel 2, las secciones: en el cuerpo de la tira.
 *   - Nivel 3, los subítems de la sección elegida: botones redondos en vertical sobre el lado izquierdo.
 *
 * Cómo se dibuja cada nivel está abierto a propósito: esta es la primera forma, para mirarla y decidir (§5, P2).
 */
export default function ModeSlice({ mode, selected, reachable, onOpen, onLocked }: {
  mode: NavigationModeId;
  selected: string;
  reachable: (section: string) => boolean;
  onOpen: (section: string) => void;
  onLocked: () => void;
}) {
  const { t } = useI18n();
  const plus = usePlus();
  const current = NAVIGATION.find(item => item.id === mode)!;
  const section = current.sections.find(item => item.id === selected) ?? current.sections[0];
  const tab = useSectionTab(section.id);
  // El nivel 3 solo muestra lo que ya tiene algo que mostrar; una sección sin subítems no dibuja riel.
  const subitems = section.tabs.filter(item => tabReady(section.id, item.id));
  return <nav className="ga-slice-column" data-slice={mode} aria-label={t("navSectionsAria")}>
    <button type="button" className="ga-slice-back" onClick={showSlices} title={t("navBackToSlices")} aria-label={t("navBackToSlices")}>
      <ChevronLeft aria-hidden="true" />
    </button>
    <div className="ga-slice-column-art" aria-hidden="true" />
    {/* La palabra del modo, grande y en vertical sobre el borde izquierdo, como la barra de Escena: es la misma
        que traía la tira, y al abrirse crece y viaja hasta acá (Seba, 2026-11-22). */}
    <span className="ga-slice-column-number" aria-hidden="true">{sliceNumber(mode)}</span>
    <span className="ga-slice-column-word">{t(current.label)}</span>
    <div className="ga-slice-levels">
      {/* Nivel 3: el riel de botones redondos, pegado al borde izquierdo, al lado de la sección a la que pertenecen. */}
      <ul className="ga-slice-rail" aria-label={t("navSubitemsAria")}>
        {subitems.map((item, index) => <li key={item.id}>
          <button type="button" className="ga-slice-dot" aria-current={item.id === tab ? "true" : undefined}
            title={t(item.label)} aria-label={t(item.label)}
            onClick={() => { if (planLocked(plus, section.id, item.id)) onLocked(); else selectNavigationTab(mode, section.id, item.id); }}>
            {/* Provisional: el número del subítem. Qué lleva adentro el botón redondo se decide mirándolo (P2). */}
            <span aria-hidden="true">{index + 1}</span>
          </button>
        </li>)}
      </ul>
      {/* Nivel 2: las secciones del modo, en el cuerpo de la tira. */}
      <ul className="ga-slice-sections">
        {current.sections.map(item => {
          const locked = planLocked(plus, item.id);
          return <li key={item.id}>
            <button type="button" className="ga-slice-row" aria-current={item.id === selected ? "page" : undefined}
              title={t(item.desc)} disabled={!locked && !reachable(item.id)}
              onClick={() => { if (locked) onLocked(); else if (item.id !== selected) onOpen(item.id); }}>
              <span className="ga-slice-row-icon" aria-hidden="true">{SCENE_SECTION_ICONS[item.id]}</span>
              <strong>{t(item.label)}</strong>
              {locked && <PlanLock />}
            </button>
          </li>;
        })}
      </ul>
    </div>
  </nav>;
}
