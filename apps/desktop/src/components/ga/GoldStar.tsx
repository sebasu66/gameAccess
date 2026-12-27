import type { CSSProperties } from "react";
import "./gold-star.css";

const SVG = "http://www.w3.org/2000/svg";
const SHAPE = "ga-gold-star-shape";

/**
 * The star's drawing lives once in the document (a `<symbol>` with its gradient) and every star points at it with
 * `<use>`: one shape, shown in as many places as needed, without copying its path or its gradient.
 */
let drawn = false;
function drawShapeOnce(): void {
  if (drawn || typeof document === "undefined") return;
  drawn = true;
  const sheet = document.createElementNS(SVG, "svg");
  sheet.setAttribute("aria-hidden", "true");
  sheet.setAttribute("class", "ga-gold-star-sheet");
  sheet.innerHTML = `<defs>
    <linearGradient id="ga-gold-star-fill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" class="ga-gold-star-hi"/><stop offset=".55" class="ga-gold-star-mid"/><stop offset="1" class="ga-gold-star-lo"/>
    </linearGradient>
    <symbol id="${SHAPE}" viewBox="0 0 24 24">
      <path class="ga-gold-star-body" d="M12 1.6l3.1 6.5 7.1 1-5.2 5 1.3 7.1L12 17.8l-6.3 3.4L7 14.1l-5.2-5 7.1-1z"/>
      <path class="ga-gold-star-shine" d="M12 4.6l2 4.3 4.6.6-3.4 3.2"/>
    </symbol>
  </defs>`;
  document.body.append(sheet);
}

/**
 * The gold star (Seba, 2026-12-15): the mark of what the player likes. Stamped small on a corner of a card, it gives a
 * glint now and then. `phase` (seconds) shifts its glint so a row of stars does not flash all at once.
 */
export function GaGoldStar({ label, phase = 0, className }: { label: string; phase?: number; className?: string }) {
  drawShapeOnce();
  return <span className={`ga-gold-star${className ? ` ${className}` : ""}`} role="img" aria-label={label} title={label}
    style={{ "--ga-star-phase": `${phase}s` } as CSSProperties}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><use href={`#${SHAPE}`} /></svg>
  </span>;
}
