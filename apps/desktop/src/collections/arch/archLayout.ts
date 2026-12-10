/**
 * La geometría de la vista de miniaturas: cada figura tiene su carril en perspectiva y está parada al fondo de su
 * franja. Todo se mide en `u`, una centésima del ancho de una escena 16:9 que entra en la página.
 */
import { ARCH_PAGE } from "./archGames";

export interface ArchSpot {
  /** El tamaño plano de la franja y la transformación que la acuesta en el suelo. */
  width: number; height: number; transform: string;
  /** Dónde se para la figura y su alto. */
  left: number; bottom: number; figure: number;
}
type Point = [number, number];

/** Transformación en perspectiva que lleva un rectángulo w×h a cuatro esquinas (arriba izq. y der., abajo der. e izq.). */
function lay(w: number, h: number, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: [Point, Point, Point, Point]): string {
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dy1 * dx2, g = (sx * dy2 - sy * dx2) / det, k = (dx1 * sy - dy1 * sx) / det;
  return `matrix3d(${[(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].join()})`;
}

/** Ancho y alto del tablero, en `u`. */
export const BOARD = { width: 98, height: 32 };
const feetOf = (near: boolean) => (near ? 10.4 : 14.6);
/** Largo de franja libre para el nombre, en `u`: menos lo que queda fuera de la página o bajo la figura. */
export const nameRoom = (near: boolean) => feetOf(near) + .5 - 2.95;

/** Cuánto crece la elegida: lo mismo la figura que su franja, para que sigan midiendo lo que mide la base. */
const GROW = .18;

export function archSpots(near: readonly boolean[], chosen: number, u: number): ArchSpot[] {
  const W = BOARD.width * u, H = BOARD.height * u, horizon = 78 * u, middle = W / 2;
  // La elegida se ensancha lo que sus vecinas ceden: el resto no se mueve y el puntero no pierde su carril.
  const weights = near.map(() => 1);
  const sides = chosen >= 0 ? [chosen - 1, chosen + 1].filter(side => side >= 0 && side < near.length) : [];
  for (const side of sides) weights[side] = 1 - GROW / sides.length;
  if (sides.length) weights[chosen] = 1 + GROW;
  // El carril de una página llena, haya las figuras que haya: a su altura mide lo mismo que la base de la miniatura.
  const lane = W / ARCH_PAGE;
  const at = (x: number, y: number) => middle + (x - middle) * (1 - y / horizon);
  let left = (W - lane * near.length) / 2;
  return near.map((front, index) => {
    const right = left + weights[index] * lane, centre = (left + right) / 2, gap = .12 * u;
    const feet = feetOf(front) * u, top = feet + .5 * u;
    const transform = lay(lane, top, [[at(left + gap, top), H - top], [at(right - gap, top), H - top], [at(right - gap, 0), H], [at(left + gap, 0), H]]);
    const scale = weights[index];
    left = right;
    return { width: lane, height: top, transform, left: at(centre, feet), bottom: feet - .5 * u, figure: (front ? 13 : 11.4) * u * scale };
  });
}
