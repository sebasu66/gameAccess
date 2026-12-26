/**
 * Grilla de fondo de página (general): una cuadrícula cuadrada dibujada en SVG, con líneas sutiles en el dorado del
 * PLUS. El centro se apaga con una máscara radial, así el contenido de la pantalla queda sobre una trama más clara en los bordes.
 * El color y la opacidad salen de las variables del tema (page-backdrop.css); acá solo va la geometría.
 */
import { useId } from "react";
import "./page-backdrop.css";

export function PageGrid() {
  const id = useId();
  return <svg className="ga-page-grid" aria-hidden="true" focusable="false">
    <defs>
      <pattern id={`${id}-cells`} width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M40 0H0V40" fill="none" stroke="currentColor" />
      </pattern>
      <radialGradient id={`${id}-fade`} cx="50%" cy="50%" r="70%">
        <stop className="ga-page-grid-core" offset="0" /><stop className="ga-page-grid-edge" offset="1" />
      </radialGradient>
      <mask id={`${id}-mask`}>
        <rect width="100%" height="100%" fill={`url(#${id}-fade)`} />
      </mask>
    </defs>
    <rect width="100%" height="100%" fill={`url(#${id}-cells)`} mask={`url(#${id}-mask)`} />
  </svg>;
}
