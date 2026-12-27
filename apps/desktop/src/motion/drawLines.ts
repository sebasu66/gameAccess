/**
 * The structure of a page draws itself when the person enters it (Seba, 2026-12-07): mouldings, grilles, grids. Only
 * structure and ornament lines; never text, pictures or controls (the Game Access logo keeps its own animation).
 *
 * It draws once per visit: navigating to the page draws it; a re-render, a resize or something of the page opening and
 * closing does not.
 *
 * It draws in two stages: `data-draw="1"` for what is structure (the lines that build the page) and `data-draw="2"` for
 * ornament (grilles, hatching, decorative grids). To use it on a page, give each SVG line `pathLength={1}` and its stage,
 * and call `useDrawLines(root, built)`; `built` changes when the lines appear, for the pages that measure before drawing
 * them.
 *
 * It waits for the opening animation of the app to finish: drawn behind it, nobody sees it.
 */
import { useRef, type RefObject } from "react";
import { useOpeningSettled } from "../centralDialog/openingSettled";
import { gsap, useGSAP } from "./gsap";

/**
 * The two stages, in seconds. The structure goes at the pace the Game Access logo draws a letter (`--ga-hub-letter`);
 * the ornament comes after it and only a little slower.
 */
const STAGE_S: Record<number, number> = { 1: 1.1, 2: 1.4 };

export function useDrawLines(root: RefObject<HTMLElement | null>, built: unknown = null): void {
  const opened = useOpeningSettled();
  /** This visit already saw its lines drawn. */
  const drawn = useRef(false);
  useGSAP(() => {
    const lines = Array.from(root.current?.querySelectorAll<SVGGeometryElement>("[data-draw]") ?? []);
    if (!lines.length || drawn.current) return;
    // The dash goes as SVG attributes: as a CSS style GSAP rounds it to whole pixels and, with `pathLength={1}`, each line
    // jumps from hidden to whole without being traced.
    const dash = { "stroke-dasharray": 1, "stroke-dashoffset": 1 };
    // Not drawn yet, also while the opening is still on top: the page must not show them first and draw them after.
    gsap.set(lines, { attr: dash });
    if (!opened) return;
    // One stage after the other, and inside a stage every line at once.
    const timeline = gsap.timeline({ delay: 0.15, defaults: { ease: "power1.inOut" } });
    Object.entries(STAGE_S).forEach(([stage, duration]) => {
      const group = lines.filter(line => line.dataset.draw === stage);
      if (group.length) timeline.to(group, { attr: { "stroke-dashoffset": 0 }, duration });
    });
    // Drawn, the lines are left as the page made them.
    timeline.call(() => {
      drawn.current = true;
      lines.forEach(line => Object.keys(dash).forEach(name => line.removeAttribute(name)));
    });
  }, { scope: root, dependencies: [opened, built], revertOnUpdate: true });
}
