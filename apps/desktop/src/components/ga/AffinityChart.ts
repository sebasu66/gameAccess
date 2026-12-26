import { gsap, motionOk } from "../../motion/gsap";
import css from "./affinity-chart.css?inline";
import { adoptStyles, ElementBase } from "./shadowStyles";

/**
 * <ga-affinity-chart>: a web component, so the same piece can be shown anywhere (the game sheet, a card, a report) without React.
 * A box of its own with its title on top and, under it, a radar of N axes — the game's own genre mix against the player's taste.
 * It shows no percentage: the drawing is the answer. Set the properties, not attributes:
 *   el.heading   the title ("Afinidad de género")
 *   el.label     the accessible description (also its tooltip)
 *   el.axes      [{ id, label, art?, svg? }]  `art` is a picture URL (the hive symbols); `svg` is the markup of a drawn icon, used when there is no art
 *   el.game      one value 0..1 per axis; 1 lights the axis
 *   el.user      one value 0..1 per axis
 * A square viewBox makes the icons and radar scale together within the plot area.
 */
export interface AffinityAxis { id: string; label: string; art?: string; svg?: string; positive?: number; negative?: number; known?: boolean }

const ICON = 30, GAP = 18, SIZE = 288, CENTER = SIZE / 2, MARK = 19;
const esc = (text: string) => text.replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] as string);

export class GaAffinityChart extends ElementBase {
  private state = { noData: "", heading: "", label: "", axes: [] as AffinityAxis[], game: [] as number[], user: [] as number[] };
  private drawn = "";

  constructor() {
    super();
    adoptStyles(this.attachShadow({ mode: "open" }), css);
  }

  get noData() { return this.state.noData; }
  set noData(value: string) { this.state.noData = value; this.render(); }
  get heading() { return this.state.heading; }
  set heading(value: string) { this.state.heading = value; this.render(); }
  get label() { return this.state.label; }
  set label(value: string) { this.state.label = value; this.render(); }
  get axes() { return this.state.axes; }
  set axes(value: AffinityAxis[]) { this.state.axes = value; this.render(); }
  get game() { return this.state.game; }
  set game(value: number[]) { this.state.game = value; this.render(); }
  get user() { return this.state.user; }
  set user(value: number[]) { this.state.user = value; this.render(); }

  connectedCallback() { this.render(); }

  private point(index: number, value: number, radius: number): [number, number] {
    const angle = -Math.PI / 2 + index * 2 * Math.PI / this.state.axes.length;
    return [CENTER + Math.cos(angle) * radius * value, CENTER + Math.sin(angle) * radius * value];
  }
  private shape(values: number[], radius: number) { return values.map((value, index) => this.point(index, value, radius).map(coord => coord.toFixed(1)).join(",")).join(" "); }

  private render() {
    const { heading, label, axes, game, user } = this.state, root = this.shadowRoot;
    if (!root || !this.isConnected || !axes.length || (game.length !== 0 && game.length !== axes.length) || user.length !== axes.length) return;
    this.setAttribute("role", "img");
    this.setAttribute("aria-label", label);
    const key = JSON.stringify(this.state);
    if (key === this.drawn) return;
    const first = !this.drawn;
    this.drawn = key;
    const iconAt = CENTER - ICON / 2 - 8, radius = iconAt - GAP;
    const rings = [.25, .5, .75, 1].map(level =>
      '<circle class="ring ' + (level === .5 ? 'neutral' : '') + '" cx="144" cy="144" r="' + radius * level + '"/>'
    ).join("");
    const nodes = user.map((value,index) => {
      const [x,y] = this.point(index,value,radius);
      return '<circle class="vertex" cx="' + x + '" cy="' + y + '" r="3"/>';
    }).join("");
    const spokes = axes.map((_, index) => { const [x, y] = this.point(index, 1, radius); return `<line class="spoke" x1="${CENTER}" y1="${CENTER}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("");
    const icons = axes.map((axis, index) => {
      const [x, y] = this.point(index, 1, iconAt), at = `x="${(x - ICON / 2).toFixed(1)}" y="${(y - ICON / 2).toFixed(1)}" width="${ICON}" height="${ICON}"`;
      const body = axis.art ? `<image href="${esc(axis.art)}" ${at}/>` : (axis.svg ?? "").replace(/\swidth="[^"]*"\sheight="[^"]*"/, ` ${at}`);
      const [px, py] = this.point(index, 1, 131);
      const [first, ...rest] = axis.label.split(" ");
      const counts = (axis.positive ?? 0) + (axis.negative ?? 0)
        ? '<tspan class="yes">+' + axis.positive + '</tspan> / <tspan class="no">−' + axis.negative + '</tspan>' : esc(this.state.noData);
      const badge = '<g class="badge" transform="translate(' + px.toFixed(1) + ' ' + py.toFixed(1) + ')">'
        + '<rect x="-42" y="-20" width="84" height="40" rx="7"/>'
        + '<text class="name" y="-7">' + esc(first) + '</text><text class="name" y="4">' + esc(rest.join(" ")) + '</text>'
        + '<text class="count" y="15">' + counts + '</text></g>';
      // The group's icon on a round plate where the badge goes, for a radar too small for text (the report slides).
      const mark = axis.art ? '<g class="mark" transform="translate(' + px.toFixed(1) + ' ' + py.toFixed(1) + ')"><circle r="' + MARK + '"/>'
        + '<image href="' + esc(axis.art) + '" x="' + -MARK * .62 + '" y="' + -MARK * .62 + '" width="' + MARK * 1.24 + '" height="' + MARK * 1.24 + '"/></g>' : "";
      return '<g class="icon" data-name="' + esc(axis.label) + '"><title>' + esc(axis.label) + '</title><g class="compact">' + body + '</g>' + badge + mark + '</g>';
    }).join("");
    const head = `<div class="head"><span class="title">${esc(heading)}</span></div>`;
    root.innerHTML = `<div class="group">${head}`
      + `<svg class="radar" viewBox="${this.classList.contains("ga-profile-chart") ? "-3 -3 294 294" : "-24 -16 336 320"}" preserveAspectRatio="xMidYMid meet" focusable="false" aria-hidden="true"><circle class="disc" cx="144" cy="144" r="145"/><circle class="ring" cx="144" cy="144" r="145"/><circle class="ring rim" cx="144" cy="144" r="141"/>${rings}${spokes}`
      + `<polygon class="user" points="${this.shape(user, radius)}"/>` + (game.length ? `<polygon class="game" points="${this.shape(game, radius)}"/>` : "") + `${nodes}${icons}</svg></div>`;
    // Over a genre's icon, the title says its name.
    const line = root.querySelector(".title");
    if (line) root.querySelectorAll<SVGGElement>(".icon").forEach(icon => {
      icon.addEventListener("pointerenter", () => { line.textContent = icon.dataset.name ?? ""; });
      icon.addEventListener("pointerleave", () => { line.textContent = heading; });
    });
    if (first && motionOk()) gsap.from([...root.querySelectorAll(".game, .user, .match")], { opacity: .55, svgOrigin: `${CENTER} ${CENTER}`, duration: .9, ease: "back.out(1.4)", delay: .5 });
  }
}

if (typeof customElements !== "undefined" && !customElements.get("ga-affinity-chart")) customElements.define("ga-affinity-chart", GaAffinityChart);
