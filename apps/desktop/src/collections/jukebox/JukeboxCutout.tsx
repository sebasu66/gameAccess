import type { CSSProperties } from "react";
import { heroOf } from "./jukeboxHeroes";

const cutouts = import.meta.glob<string>("../../assets/rocola/esquina-*-recorte.webp", { eager: true, query: "?url", import: "default" });

/**
 * El personaje del género sin fondo, encima de su escena: cuando el círculo se agranda, crece con ella y se asoma. Las
 * dos imágenes son el mismo cuadrado, pensado para la esquina, así que calzan sin cuentas.
 */
export default function JukeboxCutout({ art, own, fit }: { art: string; own?: string; fit?: CSSProperties }) {
  const source = own ?? heroOf(art) ?? cutouts[`../../assets/rocola/esquina-${art}-recorte.webp`];
  if (!source) return null;
  return <div className="ga-juke-pop" aria-hidden="true"><img key={source} src={source} alt="" draggable={false} style={fit} /></div>;
}
