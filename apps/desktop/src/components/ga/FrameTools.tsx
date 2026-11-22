import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n";
import type { TranslationKey } from "../../i18n";
import { GaPadButton } from "./PadButton";
import "./frame-tools.css";

/**
 * La botonera del marco (vault/Navegación por tiras.md §3b).
 *
 * Lo secundario —ayuda, cuenta, configuración y las novedades del proyecto— no es una página de uso regular: no va en
 * las tiras, va en una botonera que sale del marco, arriba a la izquierda. Derecha descartada: ahí están los botones
 * de ventana, los avisos del catálogo y la columna de Actividad.
 *
 * El marco es otro tipo de hardware y tiene su propio estilo, así que acá sí van los mini LED: cada botón es un
 * `<icono-led>` (public/ga/icono-led.js, el mismo de examples/matriz-led) que dibuja su ícono como matriz de LEDs y
 * late al tocarlo. El elemento se registra solo desde index.html; si todavía no cargó, el botón sigue siendo un botón.
 */
export type FrameTool = "news" | "help" | "account" | "settings";

/** Qué muestra cada botón: su ícono, su nombre y el orden en que van. El engranaje, el más lejos de la marca. */
const TOOLS: readonly { id: FrameTool; icon: string; label: TranslationKey }[] = [
  { id: "news", icon: "info.svg", label: "navModeGameAccess" },
  { id: "help", icon: "pregunta.svg", label: "navHelpShortcut" },
  { id: "account", icon: "usuario.png", label: "navMyAccount" },
  { id: "settings", icon: "configuracion.png", label: "navModeSettings" },
];

/** El elemento de los LEDs es un custom element, no un componente de React. */
declare global {
  namespace JSX {
    interface IntrinsicElements {
      "icono-led": { src: string; alt?: string; density?: string; color?: string; "color-mode"?: string; brightness?: string; "reveal-ms"?: string; "reveal-mode"?: string; class?: string; ref?: React.Ref<HTMLElement> };
    }
  }
}
type LedElement = HTMLElement & { pulse?: () => void };

export default function FrameTools({ onOpen }: { onOpen: (tool: FrameTool) => void }) {
  const { t } = useI18n();
  const strip = useRef<HTMLDivElement>(null);
  // El elemento de los LEDs solo acepta un color en un atributo, así que el token del marco se le pasa a mano.
  useEffect(() => {
    const colour = getComputedStyle(document.documentElement).getPropertyValue("--ga-tools-led").trim();
    if (/^#[0-9a-f]{6}$/i.test(colour)) strip.current?.querySelectorAll("icono-led").forEach(led => led.setAttribute("color", colour));
  }, []);
  const press = (tool: FrameTool, index: number) => {
    strip.current?.querySelectorAll<LedElement>("icono-led")[index]?.pulse?.();
    onOpen(tool);
  };
  // Paso 3 (Seba, 2026-11-20): cuatro botones físicos, no una pantalla. Cada uno es la tecla de SVG que ya existe
  // (GaPadButton, §4.42) con el ícono dibujado como matriz de LEDs en dorado cobrizo, directo sobre su cara: la
  // ventanita de vidrio quedaba entera detrás del display, que es opaco, y solo sumaba una línea alrededor.
  // Va al body, como el resto del marco: dentro de la capa del shell (z-index 50) el metal del bisel la tapaba entera.
  // `reveal-ms="0"`: sin animación de entrada. Es un control permanente, y el «reveal» se queda a medias cuando la
  // ventana no está al frente, porque depende de cuadros que el navegador no entrega en segundo plano.
  return createPortal(<div className="ga-tools" ref={strip} role="group" aria-label={t("navToolsAria")}>
    {TOOLS.map((tool, index) => <GaPadButton key={tool.id} className="ga-tool" label={t(tool.label)}
      onClick={() => press(tool.id, index)}
      icon={<icono-led src={`/ga/botonera/${tool.icon}`} density="16" brightness="2" color-mode="mono" reveal-ms="0" />} />)}
  </div>, document.body);
}
