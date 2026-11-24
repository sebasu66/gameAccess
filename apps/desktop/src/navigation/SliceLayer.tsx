import { useI18n } from "../i18n";
import { NAVIGATION, type NavigationModeId } from "./navigationTree";
import { sliceNumber } from "./sliceNav";
import { SCENE_SECTION_ICONS } from "./sceneSectionIcons";

/** La frase de cada modo, la misma que usa el menú de hoy. */
const PHRASES = {
  explore: "sceneCatalogPhrase", play: "sceneLibraryPhrase",
  manage: "sceneLibraryPhrase", parental: "sceneSettingsPhrase",
} as const;

/**
 * La capa de las cuatro tiras (vault/Navegación por tiras.md §3.1–§3.2): mientras está, es toda la pantalla.
 *
 * Los dos estados son de CSS, no de React: la tira bajo el puntero o con el foco crece (`--ga-slice-grow`) y las
 * otras se quedan con lo suyo (`--ga-slice-rest`). Un clic la abre de verdad y la capa se va.
 *
 * Las secciones que se ven adentro son una muestra, no botones: el nivel 2 se elige en la tira ya abierta (§3.4),
 * así no hay un botón adentro de otro.
 */
/**
 * `leaving` es la tira que se acaba de elegir: la capa se queda montada mientras dura el movimiento, con esa tira
 * oculta —detrás ya está el fondo del modo, idéntico— y las otras tres animándose por encima (Seba, 2026-11-22).
 */
export default function SliceLayer({ onOpen, leaving }: { onOpen: (mode: NavigationModeId) => void; leaving?: NavigationModeId | null }) {
  const { t } = useI18n();
  return <div className="ga-slices" role="group" aria-label={t("navModesAria")} data-leaving={leaving ?? undefined} aria-hidden={leaving ? true : undefined}>
    {NAVIGATION.map((mode, index) => <button key={mode.id} type="button" className="ga-slice" data-slice={mode.id}
      data-chosen={mode.id === leaving ? "" : undefined} tabIndex={leaving ? -1 : undefined}
      // Las de más al centro quedan por encima de las de los costados: son columnas de una misma tabla.
      style={{ zIndex: NAVIGATION.length - Math.abs(index - (NAVIGATION.length - 1) / 2) }}
      aria-label={t(mode.label)} onClick={() => onOpen(mode.id)}>
      <span className="ga-slice-art" aria-hidden="true" />
      <span className="ga-slice-number" aria-hidden="true">{sliceNumber(mode.id)}</span>
      <span className="ga-slice-word" aria-hidden="true">{t(mode.label)}</span>
      <span className="ga-slice-open" aria-hidden="true">
        <strong className="ga-slice-name">{t(mode.label)}</strong>
        <span className="ga-slice-phrase">{t(PHRASES[mode.id])}</span>
        <span className="ga-slice-preview">{mode.sections.map(section => <span key={section.id} className="ga-slice-chip">
          <i>{SCENE_SECTION_ICONS[section.id]}</i>{t(section.label)}
        </span>)}</span>
      </span>
    </button>)}
  </div>;
}
