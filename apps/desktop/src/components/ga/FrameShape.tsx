import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { gsap, motionOk, useGSAP } from "../../motion/gsap";

/**
 * The drawn shapes of the framed tabs (GaTabs `frame`): each one is an SVG measured at its real size, so the slant, the
 * bevels and the moulding keep their proportions at any width. Only geometry lives here; every size is read from the
 * --ga-frame-* tokens (templates/base.css) and every colour from the roles of the flavor (tab-frame.css classes).
 */
interface Metrics { w: number; h: number; lean: number; cut: number; mould: number; tick: number }

function useMetrics() {
  const ref = useRef<SVGSVGElement>(null);
  const [m, setM] = useState<Metrics | null>(null);
  useLayoutEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const read = () => {
      const style = getComputedStyle(svg), size = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
      const w = svg.clientWidth, h = svg.clientHeight;
      if (w && h) setM({ w, h, lean: size("--ga-frame-lean"), cut: size("--ga-frame-cut"), mould: size("--ga-frame-mould"), tick: size("--ga-frame-tick") });
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);
  return { ref, m };
}

/**
 * The shape draws itself once, when it is first measured: every line is traced along its length (stroke dash), one after the other,
 * and the plates fade in under them, like the logo of the splash. Afterwards the dashes are cleared so the shape can resize freely.
 */
function useDrawOn(ref: RefObject<SVGSVGElement>, ready: boolean, delay: number, animate: boolean, onDrawn?: () => void) {
  const drawn = useRef(false);
  useGSAP(() => {
    const svg = ref.current;
    if (!ready || drawn.current || !svg || !animate) return;
    drawn.current = true;
    const lines = [...svg.querySelectorAll<SVGGeometryElement>(".ga-shape-edge, .ga-shape-ring, .ga-shape-cap, .ga-shape-notch, .ga-shape-bracket")]
      .filter(line => typeof line.getTotalLength === "function" && getComputedStyle(line).display !== "none");
    const plates = svg.querySelectorAll(".ga-shape-fill");
    if (!motionOk() || (!lines.length && !plates.length)) { onDrawn?.(); return; }
    for (const line of lines) { const length = line.getTotalLength(); line.style.strokeDasharray = String(length); line.style.strokeDashoffset = String(length); }
    gsap.set(plates, { opacity: 0 });
    const clear = () => { for (const line of lines) { line.style.strokeDasharray = ""; line.style.strokeDashoffset = ""; } };
    gsap.timeline({ delay, defaults: { ease: "power2.inOut" }, onComplete: () => { clear(); onDrawn?.(); } })
      .to(lines, { strokeDashoffset: 0, duration: .9, stagger: .07 })
      .to(plates, { opacity: 1, duration: .5 }, "<.25");
    return clear;
  }, { dependencies: [ready, animate], scope: ref });
}

const pts = (list: Array<[number, number]>) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

type Point = [number, number];

/** Cuts every corner of a convex polygon (clockwise on screen) by `cuts[i]` along both its edges: no point is left, each ends in a bevel. */
function bevel(poly: Point[], cuts: number[]): Point[] {
  const out: Point[] = [];
  poly.forEach((p, i) => {
    const prev = poly[(i - 1 + poly.length) % poly.length], next = poly[(i + 1) % poly.length], c = cuts[i];
    const toward = (q: Point): Point => { const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1; return [p[0] + dx / len * c, p[1] + dy / len * c]; };
    out.push(toward(prev), toward(next));
  });
  return out;
}

/** The same polygon moved `k` inwards (every edge shifted, then the neighbours meet again). */
function inset(poly: Point[], k: number): Point[] {
  const lines = poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
    return { x: p[0] - dy / len * k, y: p[1] + dx / len * k, dx, dy };
  });
  return lines.map((b, i) => {
    const a = lines[(i - 1 + lines.length) % lines.length], det = a.dx * b.dy - a.dy * b.dx || 1;
    const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / det;
    return [a.x + a.dx * t, a.y + a.dy * t] as Point;
  });
}

/**
 * One tab: a slanted plate with bevelled corners (two fills), its edge, a second line inside it, bright corner brackets on the two
 * sharp corners, a few slashes (grooves) at both ends and, when selected, a bright cap.
 */
export function TabShape({ delay = 0, animate = true }: { delay?: number; animate?: boolean }) {
  const { ref, m } = useMetrics();
  const id = useId();
  useDrawOn(ref, Boolean(m), delay, animate);
  return <svg ref={ref} className="ga-shape ga-tab-shape" aria-hidden="true" focusable="false">
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop className="ga-shape-stop-a" offset="0" /><stop className="ga-shape-stop-b" offset="1" /></linearGradient></defs>
    {m && (() => {
      const { w, h, lean: L, mould: k, cut } = m, big = cut * .6, small = cut * .3;
      // Clockwise from the top-left: the two sharp corners (top right, bottom left) lose more than the two blunt ones.
      const base: Point[] = [[L, 0], [w, 0], [w - L, h], [0, h]];
      const outer = bevel(base, [small, big, small, big]);
      const ring = inset(outer, k * 1.4);
      const [tlA, tlB, trA, trB, brA, brB, blA, blB] = outer;
      const slashY = h * .5, sh = h * .22;
      const slashes = (x: number, step: number) => [0, 1, 2].map(n => `M${x + n * step + sh * .5} ${slashY - sh}L${x + n * step - sh * .5} ${slashY + sh}`).join("");
      // The same room (g) between the edge and the first groove at each end; the label keeps it too (--ga-frame-tab-pad).
      const g = k * 5.5, grooves = slashes(w - L * .5 - g, -k * 2.2) + slashes(L * .5 + g, k * 2.2);
      const corner = (a: Point, b: Point, far: Point) => `M${far[0].toFixed(1)} ${far[1].toFixed(1)}L${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
      return <>
        <polygon className="ga-shape-fill" points={pts(outer)} fill={`url(#${id})`} />
        <polygon className="ga-shape-ring" points={pts(ring)} />
        <polygon className="ga-shape-edge" points={pts(outer)} />
        <path className="ga-shape-bracket is-tab" d={corner(trA, trB, tlB) + ` M${trB[0].toFixed(1)} ${trB[1].toFixed(1)}L${brA[0].toFixed(1)} ${brA[1].toFixed(1)}`} />
        <path className="ga-shape-bracket is-tab" d={corner(blA, blB, brB) + ` M${blA[0].toFixed(1)} ${blA[1].toFixed(1)}L${tlA[0].toFixed(1)} ${tlA[1].toFixed(1)}`} />
        <path className="ga-shape-notch" d={grooves} />
        <path className="ga-shape-cap" d={`M${L + cut} 1H${w - cut}`} />
        <path className="ga-shape-notch" d={`M${L + k * 2} ${h - 1}H${L + k * 2 + m.tick * .6}M${w - L - k * 2 - m.tick * .6} ${h - 1}H${w - L - k * 2}`} />
      </>;
    })()}
  </svg>;
}

/** The panel's moulding: a thin top edge with dots; bright brackets in the two lower corners, a second line along the foot and a small step at the middle. */
export function PanelMoulding({ className = "", delay = 0, animate = true, onDrawn }: { className?: string; delay?: number; animate?: boolean; onDrawn?: () => void }) {
  const { ref, m } = useMetrics();
  useDrawOn(ref, Boolean(m), delay, animate, onDrawn);
  return <svg ref={ref} className={`ga-shape ga-panel-moulding ${className}`.trim()} aria-hidden="true" focusable="false">
    {m && (() => {
      const { w, h, cut: c, mould: k, tick: t } = m, mid = w / 2, step = k * 2;
      const bracketL = `M1 ${h - c - t}V${h - c}L${c} ${h - 1}H${c + t}`;
      const bracketR = `M${w - 1} ${h - c - t}V${h - c}L${w - c} ${h - 1}H${w - c - t}`;
      const inner = `M${k * 2} ${h - c - t * 0.5}V${h - c - k}L${c + k} ${h - k * 2}H${w - c - k - 1}L${w - k * 2} ${h - c - k}V${h - c - t * 0.5}`;
      const notch = `M${mid - t} ${h - 1}H${mid - step} L${mid - step / 2} ${h - 1 - step}H${mid + step / 2}L${mid + step} ${h - 1}H${mid + t}`;
      // The top edge: a thin line across, bright corner brackets, a short second line and a run of dots on each side (the middle is the tabs').
      const edge = `M0 .5H${w}`;
      const dots = `M${t * .7} ${k * 2}H${w * .3}M${w - t * .7} ${k * 2}H${w - w * .3}`;
      return <>
        <path className="ga-shape-ring" d={inner} />
        <path className="ga-shape-ring" d={edge} />
        <path className="ga-shape-dots" d={dots} />
        <path className="ga-shape-notch" d={notch} />
        <path className="ga-shape-bracket" d={bracketL} />
        <path className="ga-shape-bracket" d={bracketR} />
      </>;
    })()}
  </svg>;
}
