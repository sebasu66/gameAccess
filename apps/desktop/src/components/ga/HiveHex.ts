import css from "./hive-hex.css?inline";
import { adoptStyles, ElementBase } from "./shadowStyles";

/**
 * <ga-hive-hex>: THE hexagon of the hive — the hub, each genre and each game are this same piece, so they share one body, one
 * texture (circuit pattern near the edges, grain, a glass sheen and an inner shadow) and one way of
 * lighting up. What changes is only what it is given, as attributes:
 *   hue     0..360: tinted glass (a genre). Without it the body is the plain face colour (the hub).
 *   symbol  picture URL of a white glyph drawn over the glass (a genre).  lift: how far above the centre it sits (fraction of the hexagon).
 *   art     picture URL shown in the hexagon (a game).  fit: "logo" puts it small and centred over the palette tone instead of filling it.
 *   aspect  the picture's preserveAspectRatio.  left / right: the colours the body takes behind the picture, from its two sides.
 * `clear` (with `off`): only its glass (texture, rim, edge) with nothing behind it, to lay over a picture.
 * `off`: an unlit, empty place of the hive: the same glass, dark, with only a thin line of light along its edge.
 * It lights up with the custom property --ga-hive-lit (0..1) and takes its resting colour from --ga-hive-face-now, both set by whoever
 * places it (library-hive.css); every size, colour and time comes from the --ga-hive-* tokens. It fills the box it is given and takes no pointer.
 */
const W = 200, H = 173.2, X = 50;
/** The hexagon is drawn at this part of its place (LibraryHive FACE): pictures keep the sizes they were measured with. */
/** How much of the room inside the hexagon a logo may take, so it keeps clear of the edge. */
const LOGO_FIT = .74;
/** Under this lightness (0..255) a logo has too little contrast against the dark body and is inverted. */
const LOGO_INVERT_BELOW = 80;
const FACE = .88, K = 1 / FACE, CY = H / 2;
const hexagon = (inset: number) => {
  const cx = W / 2;
  return [[W, CY], [W - X, H], [X, H], [0, CY], [X, 0], [W - X, 0]]
    .map(([x, y]) => `${(cx + (x - cx) * (1 - inset / cx)).toFixed(1)},${(CY + (y - CY) * (1 - inset / cx)).toFixed(1)}`).join(" ");
};
const esc = (text: string) => text.replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] as string);

export class GaHiveHex extends ElementBase {
  static observedAttributes = ["hue", "symbol", "lift", "art", "fit", "aspect", "left", "right", "off", "shape", "tint", "clear"];
  private drawn = "";
  constructor() { super(); adoptStyles(this.attachShadow({ mode: "open" }), css); }
  connectedCallback() { this.render(); }
  attributeChangedCallback() { this.render(); }
  private get = (name: string) => this.getAttribute(name) ?? "";

  private render() {
    const root = this.shadowRoot;
    if (!root) return;
    const [hue, symbol, lift, art, fit, aspect, left, right] = HiveHexAttrs.map(this.get);
    const off = this.hasAttribute("off");
    const shape = this.get("shape"), tint = this.get("tint");
    const key = [hue, symbol, lift, art, fit, aspect, left, right, off, shape, tint, this.hasAttribute("clear")].join("|");
    if (key === this.drawn) return;
    this.drawn = key;
    this.style.setProperty("--hue", hue || "0");
    this.style.setProperty("--tint", tint || "200");
    const tinted = hue !== "", logo = fit === "logo", sizes = aspect || "xMidYMid slice";
    const outer = hexagon(0);
    const back = tinted ? `<polygon class="body glass" points="${outer}"/>`
      : left && right && art && !logo ? `<polygon class="body" points="${outer}" fill="url(#sides)"/>`
      : `<polygon class="body ${logo ? "is-logo" : ""}${off ? " is-off" : ""}" points="${outer}"/>`;
    // A logo is centred by what it really draws (shape = left, top, width, height as fractions of its picture, the picture's pixels, and 1 if it is dark).
    const [sx, sy, sw, sh, pw, ph, lum] = shape ? shape.split(",").map(Number) : [0, 0, 1, 1, 0, 0, 255];
    // A logo too dark for the body is drawn in its opposite colours (an exact inversion, nothing blurred): black turns white and each hue its complement.
    const tone = lum < LOGO_INVERT_BELOW ? " is-inverted" : "";
    const room = { w: 132 * K, h: .56 * 173.2 * K };
    const logoBox = () => {
      if (!shape) return `x="${(W / 2 - 66 * K).toFixed(1)}" y="${(CY - .28 * 173.2 * K).toFixed(1)}" width="${room.w.toFixed(1)}" height="${room.h.toFixed(1)}"`;
      // The logo's own rectangle must fit inside the hexagon, whose sides slant: a half width a and half height b fit when a <= (100 - b * tan 30deg) * LOGO_FIT.
      // So a wide logo may be wide and a tall or square one is kept lower, instead of leaving the hexagon by its corners.
      const ratio = (sw * pw) / (sh * ph), drawn = Math.min(room.h, (100 * LOGO_FIT) / (ratio / 2 + .2887 * LOGO_FIT), room.w / ratio);
      const scale = drawn / (sh * ph), w = pw * scale, h = ph * scale;
      return `x="${(W / 2 - (sx + sw / 2) * w).toFixed(1)}" y="${(CY - (sy + sh / 2) * h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"`;
    };
    const picture = art ? (logo
      ? `<image class="art${tone}" href="${esc(art)}" preserveAspectRatio="${shape ? "none" : esc(sizes)}" ${logoBox()}/>`
      : `<image class="art" mask="url(#fade-sides)" href="${esc(art)}" preserveAspectRatio="${esc(sizes)}" x="${(W / 2 - 70 * K).toFixed(1)}" y="${(CY - 86.6 * K + .12 * 173.2 * K).toFixed(1)}" width="${(140 * K).toFixed(1)}" height="${(.84 * 173.2 * K).toFixed(1)}"/>`) : "";
    const side = symbol ? 2 * 100 * .36 * K : 0, at = (CY - 100 * (Number(lift) || 0) * K - side / 2).toFixed(1);
    // The overlay of the first badges (public/ga/colmena/glass-texture.png: their circuit plates and frame, taken from the pictures): it gives the glass its texture.
    const side2 = (W * 512 / 468).toFixed(1), overlay = `<image class="texture" href="/ga/colmena/glass-texture.png" x="${((W - +side2) / 2).toFixed(1)}" y="${(CY - +side2 / 2).toFixed(1)}" width="${side2}" height="${side2}" preserveAspectRatio="none"/>`;
    const box = `x="${(W / 2 - side / 2).toFixed(1)}" y="${at}" width="${side.toFixed(1)}" height="${side.toFixed(1)}"`;
    // The symbol is printed on the LED in opaque ink: the white picture is only the stencil, and the ink is a solid colour seen through it.
    const glyph = symbol ? `<mask id="stencil" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><image href="${esc(symbol)}" ${box}/></mask><g class="glyph"><rect class="ink" ${box} mask="url(#stencil)"/></g>` : "";
    root.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" focusable="false" aria-hidden="true"><defs>`
      + `<radialGradient id="glass" cx=".5" cy=".62" r=".7"><stop class="glass-core" offset="0"/><stop class="glass-mid" offset=".55"/><stop class="glass-rim" offset="1"/></radialGradient>`
      + `<filter id="soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.5"/></filter><filter id="halo" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="22"/></filter><filter id="spill" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>`
      + `<linearGradient id="sides" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${esc(left || "#000")}"/><stop offset="1" stop-color="${esc(right || "#000")}"/></linearGradient>`
      + `<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="#000"/><stop offset=".78" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>`
      + `<mask id="edges"><rect width="${W}" height="${H}" fill="url(#fade)"/></mask>`
      + `<linearGradient id="fade-x" x1="0" y1="0" x2="1" y2="0"><stop class="clear" offset="0"/><stop class="solid" offset=".13"/><stop class="solid" offset=".87"/><stop class="clear" offset="1"/></linearGradient>`
      + `<mask id="fade-sides" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#fade-x)"/></mask>`
      + `<radialGradient id="shade" cx=".5" cy=".5" r=".62"><stop class="shade-mid" offset=".68"/><stop class="shade-edge" offset="1"/></radialGradient>`
      + `<linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1"><stop class="sheen-top" offset="0"/><stop class="sheen-end" offset=".62"/></linearGradient>`
      + `<pattern id="circuit" width="26" height="16" patternUnits="userSpaceOnUse"><path d="M0 4h9v4h6M15 8v5h11M4 16v-5M20 0v4h6"/><rect x="9" y="2" width="5" height="3"/><rect x="18" y="11" width="4" height="3"/></pattern>`
      + `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.6 -.55"/></filter>`
      + `<clipPath id="hex"><polygon points="${outer}"/></clipPath></defs>`
      + `${tinted ? `<polygon class="halo" points="${outer}" filter="url(#halo)"/>` : ""}${tinted ? `<polygon class="spill" points="${outer}" transform="translate(0 -7)" filter="url(#spill)"/>` : ""}<g clip-path="url(#hex)">${back}${picture}`
      + `<polygon points="${outer}" fill="url(#shade)"/>`
      + `<polygon points="${outer}" fill="url(#sheen)"/>${overlay}<polygon class="rim" points="${outer}" filter="url(#soft)"/></g>`
      + `<polygon class="edge" points="${outer}"/>${glyph}</svg>`;
  }
}
const HiveHexAttrs = ["hue", "symbol", "lift", "art", "fit", "aspect", "left", "right", "off"];

if (typeof customElements !== "undefined" && !customElements.get("ga-hive-hex")) customElements.define("ga-hive-hex", GaHiveHex);
