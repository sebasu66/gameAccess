/**
 * The shop grid in three card sizes, always with whole rows (Seba, 2026-12-12): from the free height, how many rows fit
 * with the card (cover 2:3 plus its title) nearest to the chosen size, and the card width that fills the height exactly.
 */
export type CardSize = "s" | "m" | "l";
export const CARD_SIZES: readonly CardSize[] = ["s", "m", "l"];

/** Cover width of each size, in CSS px: the smallest, the wished and the largest. */
export const CARD_WIDTHS: Record<CardSize, { min: number; wish: number; max: number }> = {
  s: { min: 100, wish: 135, max: 165 },
  m: { min: 150, wish: 190, max: 240 },
  l: { min: 215, wish: 270, max: 350 },
};
const COVER_RATIO = 2 / 3;
const MOST_ROWS = 8;

/**
 * `height` is the scroller's, `pad` the air kept above the row it settles on, `caption` what a card adds under its
 * cover. One row takes (height - pad) / rows, so the next one starts right where the view ends.
 */
export function fitCardWidth({ height, pad, rowGap, caption, size }: { height: number; pad: number; rowGap: number; caption: number; size: CardSize }): number {
  const { min, wish, max } = CARD_WIDTHS[size];
  const fits = Array.from({ length: MOST_ROWS }, (_, index) => ((height - pad) / (index + 1) - rowGap - caption) * COVER_RATIO).filter(width => width > 0);
  if (!fits.length) return min;
  const inRange = fits.filter(width => width >= min && width <= max);
  const off = (width: number) => Math.abs(Math.log(width / wish));
  // Rounded down: a fraction of a pixel too many would push the last title out of view.
  return Math.floor((inRange.length ? inRange : fits).reduce((best, width) => (off(width) < off(best) ? width : best)) * 2) / 2;
}
