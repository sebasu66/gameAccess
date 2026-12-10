import type { CSSProperties } from "react";

const cutouts = import.meta.glob<string>("../../assets/rocola/recorte-*.webp", { eager: true, query: "?url", import: "default" });
/**
 * Dónde está cada personaje dentro de su escena de 1536 × 864: [izquierda, arriba, abajo]. Con esto el recorte cae
 * justo encima de sí mismo. Puzles no tiene: su figura es mínima.
 */
const PLACE: Record<string, [number, number, number]> = {
  action: [69, 14, 850], adventure: [575, 69, 761], horror: [463, 56, 864], other: [441, 16, 864],
  racing: [153, 34, 807], rpg: [0, 34, 864], shooter: [238, 17, 864], simulation: [505, 19, 864],
  sports: [585, 41, 845], strategy: [297, 15, 748],
};
const SCENE = { width: 1536, height: 864 };
/** El mismo encuadre horizontal que la escena dentro del círculo (`object-position: 38%`), en partes del lado. */
const SHIFT = (1 - SCENE.width / SCENE.height) * .38;

/** El personaje del género, recortado, encima de su escena: cuando el círculo se agranda, crece más y se asoma. */
export default function JukeboxCutout({ art }: { art: string }) {
  const source = cutouts[`../../assets/rocola/recorte-${art}.webp`];
  const place = PLACE[art];
  if (!source || !place) return null;
  const [left, top, bottom] = place;
  const box = {
    left: `${(SHIFT + left / SCENE.height) * 100}%`,
    bottom: `${(1 - bottom / SCENE.height) * 100}%`,
    height: `${(bottom - top) / SCENE.height * 100}%`,
  } as CSSProperties;
  return <div className="ga-juke-pop" aria-hidden="true"><img key={source} src={source} alt="" style={box} draggable={false} /></div>;
}
