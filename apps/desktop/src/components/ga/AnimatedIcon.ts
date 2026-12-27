import css from "./animated-icon.css?inline";
import { adoptStyles, ElementBase } from "./shadowStyles";

/**
 * `<ga-animated-icon>` (docs/GUI_DESIGN.md §4.64, Seba 2026-12-07): any icon that redraws itself frame by frame, in the manner of
 * the opening of "Love, Death & Robots": flat geometric symbols swap in hard cuts, no tweening, and land on the icon itself,
 * which holds a moment before the next burst. The glyphs are our own simple shapes on a 24 × 24 grid, in the current colour.
 *
 *   <ga-animated-icon active><svg …/></ga-animated-icon>      always moving (the chosen item)
 *   <ga-animated-icon on="hover"><svg …/></ga-animated-icon>  moving while its button is pointed at or focused
 *
 * The icon is whatever is put inside; its box keeps the icon's own size, so it can go in any button or label.
 */
const GLYPHS = [
  "M5 2 12 9l7-7 3 3-7 7 7 7-3 3-7-7-7 7-3-3 7-7-7-7z",
  "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
  "M12 2 23 21H1z",
  "M12 22 2.5 12.5a6 6 0 0 1 8.5-8.5l1 1 1-1a6 6 0 0 1 8.5 8.5z",
  "M3 3h18v18H3zm5 5v8h8V8z",
  "M10 2h4v3h6v16H4V5h6zM7 9v4h4V9zm6 0v4h4V9zm-6 7v2h10v-2z",
  "M12 1 23 12 12 23 1 12z",
  "M9 2h6v7h7v6h-7v7H9v-7H2V9h7z",
];

/** One frame of a burst, how long the icon itself holds between bursts, and the frames of a burst. */
const FRAME_MS = 100;
const HOLD_MS = 2600;
const BURST = 7;

export class GaAnimatedIcon extends ElementBase {
  static observedAttributes = ["active", "on"];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private left = 0;
  private at = 0;
  private pointed = false;
  private host: Element | null = null;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    adoptStyles(root, css);
    root.innerHTML += `<slot></slot><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d=""/></svg>`;
  }

  connectedCallback() {
    this.host = this.closest("button, a, [role='button']");
    for (const name of ["pointerenter", "focus"]) this.host?.addEventListener(name, this.enter);
    for (const name of ["pointerleave", "blur"]) this.host?.addEventListener(name, this.leave);
    this.update();
  }
  disconnectedCallback() {
    for (const name of ["pointerenter", "focus"]) this.host?.removeEventListener(name, this.enter);
    for (const name of ["pointerleave", "blur"]) this.host?.removeEventListener(name, this.leave);
    this.stop();
  }
  attributeChangedCallback() { this.update(); }

  private enter = () => { this.pointed = true; this.update(); };
  private leave = () => { this.pointed = false; this.update(); };

  private update() {
    const moving = this.isConnected && (this.hasAttribute("active") || (this.getAttribute("on") === "hover" && this.pointed));
    if (!moving) { this.stop(); return; }
    if (this.timer === undefined) { this.left = BURST; this.tick(); }
  }

  private stop() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.removeAttribute("data-frame");
  }

  private tick = () => {
    if (this.left === 0) {
      this.left = BURST;
      this.removeAttribute("data-frame");
      this.timer = setTimeout(this.tick, HOLD_MS);
      return;
    }
    this.left -= 1;
    // Never the same shape twice in a row, and a different order on each burst.
    this.at = (this.at + 1 + Math.floor(Math.random() * (GLYPHS.length - 1))) % GLYPHS.length;
    this.shadowRoot?.querySelector("path")?.setAttribute("d", GLYPHS[this.at]);
    this.setAttribute("data-frame", String(this.at));
    this.timer = setTimeout(this.tick, FRAME_MS);
  };
}

if (typeof customElements !== "undefined" && !customElements.get("ga-animated-icon")) customElements.define("ga-animated-icon", GaAnimatedIcon);
