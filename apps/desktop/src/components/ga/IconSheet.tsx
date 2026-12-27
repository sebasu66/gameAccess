/**
 * The icon set, all of it, for looking at it (`?iconDemo=1`, dev builds only): every drawing with its name, plain and
 * on its disc. It is how we check a drawing reads at the size it will be used, and how we see what the set is missing.
 */
import type { CSSProperties } from "react";
import GaIcon from "./GaIcon";
import { GA_ICONS } from "./iconNames";

export default function IconSheet() {
  return <main className="ga-icon-sheet">
    <h1>Iconos de Game Access <small>{GA_ICONS.length}</small></h1>{/* i18n-ignore: hoja de trabajo, no es pantalla de la app */}
    {/* El aro del disco, para elegirlo a ojo: mismo icono con distintos grosores y blancos. */}
    <ul className="ga-icon-sheet-rims">{([["1,5 px · 18 %", "1.5px", "#f3f6f82e"], ["2 px · 45 %", "2px", "#f3f6f873"],
      ["2 px · 72 %", "2px", "#f3f6f8b8"], ["2,5 px · 100 %", "2.5px", "#f3f6f8"]] as const).map(([what, edge, line]) =>
      <li key={what} style={{ "--ga-icon-ring-edge": edge, "--ga-icon-ring-line": line } as CSSProperties}>
        <GaIcon name="mando" ring size={30} /><GaIcon name="candado" ring size={30} /><code>{what}</code>
      </li>)}</ul>
    {/* El mismo tamaño pedido, con disco y sin disco: tienen que ocupar lo mismo. */}
    <ul className="ga-icon-sheet-rims">{([22, 30, 44] as const).map(size =>
      <li key={size}><GaIcon name="mando" size={size} /><GaIcon name="mando" ring size={size} />
        <GaIcon name="cerrar" size={size} /><GaIcon name="cerrar" ring size={size} /><code>{size} px</code></li>)}
    </ul>
    {/* Cuánto se mete el dibujo dentro del disco. */}
    <ul className="ga-icon-sheet-rims">{(["54%", "62%", "70%", "78%"] as const).map(inset =>
      <li key={inset} style={{ "--ga-icon-ring-inset": inset } as CSSProperties}>
        <GaIcon name="mando" ring size={44} /><GaIcon name="candado" ring size={44} /><code>dibujo {inset}</code></li>)}
    </ul>
    {/* Y los dos colores por parámetro. */}
    <ul className="ga-icon-sheet-rims">
      <li><GaIcon name="fuego" size={30} color="#ff7a3d" /><GaIcon name="copo-de-nieve" size={30} color="#5fc9ff" /><code>color</code>{/* i18n-ignore */}</li>
      <li><GaIcon name="corona" ring size={30} color="#1a1205" background="#f0b429" /><GaIcon name="error" ring size={30} background="#7a1726" /><code>color + fondo</code>{/* i18n-ignore */}</li>
    </ul>
    <ul>{GA_ICONS.map(name => <li key={name}>
      <span className="ga-icon-sheet-show"><GaIcon name={name} size={30} /><GaIcon name={name} ring size={30} /></span>
      <code>{name}</code>
    </li>)}</ul>
  </main>;
}
