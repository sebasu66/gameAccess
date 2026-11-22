import { useI18n } from "../i18n";
import { NAVIGATION, type NavigationModeId } from "./navigationTree";

const images: Record<NavigationModeId, string> = {
  explore: "catalogo", play: "libreria", manage: "config", parental: "gameaccess",
};

/**
 * Los cuatro botones de modo, con el dibujo encendido y apagado del prototipo.
 *
 * Sin contadores: lo que hay para avisar se cuenta en la columna de Actividad, que es la que existe para eso
 * (Seba, 2026-11-19). Un numerito sobre cada botón repetía el mismo aviso en dos lugares.
 */
export default function SceneModeDock({ mode, onOpen }: {
  mode: NavigationModeId; onOpen: (mode: NavigationModeId) => void;
}) {
  const { t } = useI18n();
  return <nav className="ga-scene-dock" aria-label={t("navModesAria")}>
    <svg className="ga-scene-dock-base" viewBox="0 0 400 54" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0 54 V33 Q0 17 14 24 ${NAVIGATION.map((item, index) => {
        const center = 50 + index * 100;
        const depth = item.id === mode ? 46 : 37;
        return `C ${center - 24} 30 ${center - 21} ${depth} ${center} ${depth} S ${center + 29} 22 ${center + 50} 22`;
      }).join(" ")} V54 Z`} />
    </svg>
    {NAVIGATION.map(item => {
      const active = item.id === mode;
      const name = t(item.label);
      return <button key={item.id} type="button" className="ga-scene-mode" data-target={item.id}
        aria-current={active ? "page" : undefined} aria-label={name}
        title={name} onClick={() => { if (!active) onOpen(item.id); }}>
        <span className="ga-scene-mode-motion"><img src={`/styles/escena/btn-${images[item.id]}-${active ? "on" : "off"}.webp`} alt="" /></span>
      </button>;
    })}
  </nav>;
}
