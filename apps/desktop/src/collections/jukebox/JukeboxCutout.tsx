import type { CSSProperties } from "react";
import { heroOf } from "./jukeboxHeroes";

/**
 * El personaje del género, repetido sin el recorte del círculo: cuando este se agranda, crece con él y se asoma. Es el
 * mismo cuadrado, pensado para la esquina, así que calzan sin cuentas.
 */
export default function JukeboxCutout({ art, own, fit }: { art: string; own?: string; fit?: CSSProperties }) {
  const source = own ?? heroOf(art);
  if (!source) return null;
  return <div className="ga-juke-pop" aria-hidden="true"><img key={source} src={source} alt="" draggable={false} style={fit} /></div>;
}
