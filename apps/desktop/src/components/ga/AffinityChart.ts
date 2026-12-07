import { gsap, motionOk } from "../../motion/gsap";
import css from "./affinity-chart.css?inline";
import { adoptStyles, ElementBase } from "./shadowStyles";

/**
 * <ga-affinity-chart>: a web component, so the same piece can be shown anywhere (the game sheet, a card, a report) without React.
 * A titled box with a radar of N axes — the game's own profile against the player's taste. Set the properties, not attributes:
 *   el.heading   the word before the percentage ("Affinity")
 *   el.label     the accessible description (also its tooltip)
 *   el.axes      [{ id, label, art?, svg? }]  `art` is a picture URL (the hive symbols); `svg` is the markup of a drawn icon, used when there is no art
 *   el.game      one value 0..1 per axis; 1 lights the axis
 *   el.user      one value 0..1 per axis
 *   el.percent   the fit, 0..100, shown under the radar on one line with `heading`
 * The radar is drawn in real pixels: the icons keep their size and the shapes take the room the box gives them.
 */
export interface AffinityAxis { id: string; label: string; art?: string; svg?: string }

const ICON_BASE = 41, GAP_BASE = 32, FALLBACK = 288;
const esc = (text: string) => text.replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] as string);

export class GaAffinityChart extends ElementBase {
  private state = { heading: "", label: "", percent: -1, axes: [] as AffinityAxis[], game: [] as number[], user: [] as number[] };
  private drawn = "";
  private size = 0;
  private scale = 1;
  private watcher?: ResizeObserver;

  constructor() {
    super();
    adoptStyles(this.attachShadow({ mode: "open" }), css);
  }

  get heading() { return this.state.heading; }
  set heading(value: string) { this.state.heading = value; this.render(); }
  get label() { return this.state.label; }
  set label(value: string) { this.state.label = value; this.render(); }
  get percent() { return this.state.percent; }
  set percent(value: number) { this.state.percent = value; this.render(); }
  get axes() { return this.state.axes; }
  set axes(value: AffinityAxis[]) { this.state.axes = value; this.render(); }
  get game() { return this.state.game; }
  set game(value: number[]) { this.state.game = value; this.render(); }
  get user() { return this.state.user; }
  set user(value: number[]) { this.state.user = value; this.render(); }

  connectedCallback() {
    this.watcher = new ResizeObserver(() => { if (this.measure()) this.render(); });
    this.watcher.observe(this);
    this.measure();
    this.render();
  }
  disconnectedCallback() { this.watcher?.disconnect(); }

  /** The side of the radar: the width the box gives it, without its padding. True when it changed. */
  private measure() {
    const style = getComputedStyle(this), inner = this.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    this.scale = parseFloat(style.getPropertyValue("--ga-affinity-scale")) || 1;
    const next = Math.round(inner * this.scale) > 0 ? Math.round(inner * this.scale) : FALLBACK;
    if (Math.abs(next - this.size) < 2) return false;
    this.size = next;
    return true;
  }

  private point(index: number, value: number, radius: number): [number, number] {
    const angle = -Math.PI / 2 + index * 2 * Math.PI / this.state.axes.length, c = (this.size || FALLBACK) / 2;
    return [c + Math.cos(angle) * radius * value, c + Math.sin(angle) * radius * value];
  }
  private shape(values: number[], radius: number) { return values.map((value, index) => this.point(index, value, radius).map(coord => coord.toFixed(1)).join(",")).join(" "); }

  private render() {
    const { heading, label, percent, axes, game, user } = this.state, root = this.shadowRoot;
    if (!root || !this.isConnected || !axes.length || game.length !== axes.length || user.length !== axes.length) return;
    this.setAttribute("role", "img");
    this.setAttribute("aria-label", label);
    this.title = label;
    const size = this.size || FALLBACK, key = JSON.stringify([this.state, size]);
    if (key === this.drawn) return;
    const first = !this.drawn;
    this.drawn = key;
    const ICON = Math.round(ICON_BASE * this.scale), iconAt = size / 2 - ICON / 2 - 1, radius = iconAt - Math.round(GAP_BASE * this.scale);
    const rings = [.34, .67, 1].map(level => `<polygon class="ring" points="${this.shape(axes.map(() => level), radius)}"/>`).join("");
    const spokes = axes.map((_, index) => { const [x, y] = this.point(index, 1, radius); return `<line class="spoke" x1="${size / 2}" y1="${size / 2}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("");
    const icons = axes.map((axis, index) => {
      const [x, y] = this.point(index, 1, iconAt), at = `x="${(x - ICON / 2).toFixed(1)}" y="${(y - ICON / 2).toFixed(1)}" width="${ICON}" height="${ICON}"`;
      const body = axis.art ? `<image href="${esc(axis.art)}" ${at}/>` : (axis.svg ?? "").replace(/\swidth="[^"]*"\sheight="[^"]*"/, ` ${at}`);
      return `<g class="icon${game[index] === 1 ? " is-on" : ""}"><title>${esc(axis.label)}</title>${body}</g>`;
    }).join("");
    const score = percent >= 0 ? `<div class="score"><span>${esc(heading)}</span><b>${Math.round(percent)}%</b></div>` : "";
    const glow = (id: string) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${size / 2}" cy="${size / 2}" r="${radius}"><stop class="${id}-core" offset="0"/><stop class="${id}-mid" offset=".6"/><stop class="${id}-rim" offset="1"/></radialGradient>`;
    root.innerHTML = `<div class="band"></div><div class="group">`
      + `<svg class="radar" viewBox="0 0 ${size} ${size}" preserveAspectRatio="xMidYMid meet" focusable="false" aria-hidden="true"><defs>${glow("user")}${glow("game")}</defs>${rings}${spokes}`
      + `<polygon class="user" points="${this.shape(user, radius)}"/><polygon class="game" points="${this.shape(game, radius)}"/>${icons}</svg>${score}</div>`;
    if (first && motionOk()) gsap.from([...root.querySelectorAll(".game, .user")], { scale: 0, svgOrigin: `${size / 2} ${size / 2}`, duration: .9, ease: "back.out(1.4)", stagger: .15, delay: .5 });
  }
}

if (typeof customElements !== "undefined" && !customElements.get("ga-affinity-chart")) customElements.define("ga-affinity-chart", GaAffinityChart);
