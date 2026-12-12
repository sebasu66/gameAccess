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
const PASS = 22;
/** Lugares mínimos: con pocos juegos las figuras no se desparraman por toda la escena. */
const LANES = 6;
/** Cuánto crece la elegida. */
const GROW = .18;

export function archSpots(pieces: readonly { near: boolean; shift: number; size: number }[], chosen: number, u: number): ArchSpot[] {
  // Solo crece la elegida: las demás no se achican ni se mueven.
  const pass = pieces.length > 1 ? PASS * u : 0, half = Math.ceil(pieces.length / 2);
  const lane = (BOARD.width - PASS) * u / Math.max(LANES, pieces.length);
  const side = (BOARD.width - PASS) / 2 * u, width = BOARD.width * u;
  let left = (width - lane * pieces.length - pass) / 2;
  return pieces.map(({ near: front, shift, size }, index) => {
    if (index === half) left += pass;
    const centre = left + lane / 2;
    left += lane;
    // Corrida por el jugador, pero sin pasar de su costado: el frente del arco queda siempre libre.
    const [min, max] = !pass ? [0, width] : index < half ? [0, side] : [width - side, width];
    return { left: Math.max(min, Math.min(max, centre + shift * u)), bottom: (front ? .8 : 6.4) * u, figure: (front ? 17.5 : 15) * u * size * (index === chosen ? 1 + GROW : 1) };
  });
}
