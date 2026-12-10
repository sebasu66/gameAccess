/**
 * La geometría de la vista de miniaturas: las figuras paradas en primer plano, alejadas del arco, en dos grupos (a la
 * izquierda y a la derecha) y en dos filas intercaladas, cada una con su bandera detrás. Todo se mide en `u`, una centésima del ancho de una escena 16:9 que
 * entra en la página.
 */
export interface ArchSpot {
  /** Dónde se para la figura (su centro y sus pies) y su alto. */
  left: number; bottom: number; figure: number;
}

/** Ancho y alto del tablero, en `u`. */
export const BOARD = { width: 86, height: 28 };
/** El hueco entre el grupo de la izquierda y el de la derecha: deja a la vista el frente del arco. */
const PASS = 9;
/** Lugares mínimos: con pocos juegos las figuras no se desparraman por toda la escena. */
const LANES = 6;
/** Cuánto crece la elegida. */
const GROW = .18;

export function archSpots(near: readonly boolean[], chosen: number, u: number): ArchSpot[] {
  // La elegida se ensancha lo que sus vecinas ceden: el resto no se mueve y el puntero no pierde su lugar.
  const weights = near.map(() => 1);
  const sides = chosen >= 0 ? [chosen - 1, chosen + 1].filter(side => side >= 0 && side < near.length) : [];
  for (const side of sides) weights[side] = 1 - GROW / sides.length;
  if (sides.length) weights[chosen] = 1 + GROW;
  const pass = near.length > 1 ? PASS * u : 0, half = Math.ceil(near.length / 2);
  const lane = (BOARD.width - PASS) * u / Math.max(LANES, near.length);
  let left = (BOARD.width * u - lane * near.length - pass) / 2;
  return near.map((front, index) => {
    if (index === half) left += pass;
    const width = weights[index] * lane, centre = left + width / 2;
    left += width;
    return { left: centre, bottom: (front ? .8 : 6.4) * u, figure: (front ? 17.5 : 15) * u * weights[index] };
  });
}
