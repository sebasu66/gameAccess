/** La geometría de los diales de la rocola: qué lugares se ven y qué va en cada uno. Un dial no tiene principio ni fin. */
export const wrap = (value: number, count: number) => ((value % count) + count) % count;

/** Desde cuántas cosas un dial puede repetirlas para estar siempre lleno. */
export const ENDLESS_FROM = 5;

/**
 * Los lugares que se dibujan alrededor del elegido (0). Nunca más que la cantidad de cosas que hay: con pocas, ninguna
 * se repite en pantalla. Con `endless`, y habiendo suficientes, se llenan todos los lugares repitiéndolas: así lo nuevo
 * entra girando desde fuera de la vista.
 */
export function dialOffsets(count: number, reach: number, endless = false): number[] {
  if (count <= 0) return [];
  if (endless && count >= ENDLESS_FROM) return Array.from({ length: reach * 2 + 1 }, (_, index) => index - reach);
  const from = -Math.min(reach, Math.floor((count - 1) / 2));
  const to = Math.min(reach, Math.floor(count / 2));
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

/** Un gajo de anillo centrado en el eje horizontal, entre dos radios y con `half` grados a cada lado (camino de SVG). */
export function sector(from: number, to: number, half: number): string {
  const at = (radius: number, degrees: number) => `${(radius * Math.cos(degrees * Math.PI / 180)).toFixed(3)} ${(radius * Math.sin(degrees * Math.PI / 180)).toFixed(3)}`;
  return `M ${at(from, -half)} L ${at(to, -half)} A ${to} ${to} 0 0 1 ${at(to, half)} L ${at(from, half)} A ${from} ${from} 0 0 0 ${at(from, -half)} Z`;
}

/** Cuánto hay que quedarse quieto en un juego para que empiece a cargar lo pesado (su fondo, las capturas, el video). */
export const SETTLE_MS = 2000;
