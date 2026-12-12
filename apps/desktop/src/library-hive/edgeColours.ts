import { useEffect, useState } from "react";

/**
 * El color de los bordes de arriba y de abajo de una carátula (vault/Colmena.md).
 *
 * La colmena muestra la carátula entera, y lo que queda al costado hay que rellenarlo con **el color de ese
 * borde**, no con el del centro: en Baldur's Gate los bordes son azul grisáceo y el centro es dorado. Por eso no
 * alcanza con estirar ni agrandar la imagen: hay que mirar los píxeles (Seba, 2026-11-22).
 *
 * Se leen **las columnas de los costados**, que es donde quedan los huecos ahora que la imagen es casi cuadrada y
 * va pegada al borde de arriba. Se achica antes a una grilla chica, que es la manera barata de promediar. Si el
 * servidor de la imagen no deja leerla (sin CORS), se devuelve nada y la celda se queda con su color de siempre.
 */
export interface EdgeColours { left: string; right: string }

const SIDE = 24;
/** Cuántas columnas de cada costado entran en el promedio. */
const BAND = 3;

const known = new Map<string, EdgeColours>();
const tried = new Set<string>();

function read(url: string): Promise<EdgeColours | null> {
  return new Promise(resolve => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = SIDE; canvas.height = SIDE;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(image, 0, 0, SIDE, SIDE);
        const { data } = ctx.getImageData(0, 0, SIDE, SIDE);
        const band = (from: number) => {
          let r = 0, g = 0, b = 0;
          for (let x = from; x < from + BAND; x++) for (let y = 0; y < SIDE; y++) {
            const i = 4 * (y * SIDE + x);
            r += data[i]; g += data[i + 1]; b += data[i + 2];
          }
          const n = BAND * SIDE;
          return `rgb(${Math.round(r / n)} ${Math.round(g / n)} ${Math.round(b / n)})`;
        };
        resolve({ left: band(0), right: band(SIDE - BAND) });
      } catch { resolve(null); /* imagen de otro dominio sin permiso: no se puede leer */ }
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/** Los colores de borde de estas imágenes; van apareciendo a medida que se leen. */
export function useEdgeColours(urls: readonly string[]): Map<string, EdgeColours> {
  const [, bump] = useState(0);
  useEffect(() => {
    let alive = true;
    for (const url of urls) {
      if (!url || tried.has(url)) continue;
      tried.add(url);
      void read(url).then(colours => {
        if (!colours || !alive) return;
        known.set(url, colours);
        bump(turn => turn + 1);
      });
    }
    return () => { alive = false; };
  }, [urls.join("|")]);
  return known;
}
