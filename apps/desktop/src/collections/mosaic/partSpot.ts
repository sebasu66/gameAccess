/**
 * Dónde pone su ventana flotante una parte del mosaico: al lado de ella, a su derecha o a su izquierda según dónde haya
 * lugar, y debajo si ocupa casi todo el ancho (el banner). Así no tapa lo que se está editando.
 */
export function partSpot(part: string, width = 320): { x: number; y: number } | undefined {
  const el = document.querySelector<HTMLElement>(`.ga-mosaic [data-part="${part}"], .ga-mosaic-frame [data-part="${part}"]`);
  if (!el) return undefined;
  const box = el.getBoundingClientRect(), gap = 12;
  if (box.width > window.innerWidth * .6) return { x: Math.max(8, box.left + (box.width - width) / 2), y: box.bottom + gap };
  return { x: window.innerWidth - box.right > box.left ? box.right + gap : Math.max(8, box.left - gap - width), y: Math.max(8, box.top) };
}
