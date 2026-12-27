import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gsap } from "../../motion/gsap";
import "./pointer.css";

/** The target can arrive late, move or change: it is looked at again this often. */
const FOLLOW_MS = 300;
/** The arrow is a few mouldings, chevrons pointing outwards: the size of each, from the ring to the tip. */
const PIECES = [.7, .85, 1];
/** A full one: half its height, the thickness of its bar and how far its point goes. */
const SPAN = 18, BAR = 11, DEPTH = 15;
/** The room between the ring and the arrow, and between the tip and what it points at. */
const LIFT = 10, GAP = 8;
/** Those sizes are for a head this wide; they grow and shrink with the one they surround. */
const HEAD = 134;
/** The shortest and the longest arrow, for that head: what stands further than this has to come closer. */
const SHORT = 60, LONG = 130;

const moulding = (x: number, size: number) => {
  const h = SPAN * size, bar = BAR * size, point = DEPTH * size;
  return `M ${x} ${-h} L ${x + bar} ${-h} L ${x + bar + point} 0 L ${x + bar} ${h} L ${x} ${h} L ${x + point} 0 Z`;
};

/** The distances, from the head's centre to the edge of what it points at, that the arrow can cover. */
export function gaPointerReach(head: number, radius: number): { least: number; most: number } {
  const unit = head / HEAD, base = radius + (LIFT + GAP) * unit;
  return { least: base + SHORT * unit, most: base + LONG * unit };
}

type Aim = { radius: number; unit: number; length: number; left: number; top: number; width: number; height: number };

/**
 * The companion's orb (docs/GUI_DESIGN.md §4.63, Seba 2026-12-07): a light behind the head, cyan on the side it points to and
 * dying out on the opposite one, with half a ring on that side that fades towards its ends, and an arrow of three mouldings that light up outwards, up to what it points at. A soft
 * shade behind that thing keeps it from getting lost over pictures. It goes inside the (positioned) box of what it
 * surrounds, before it so the light stays behind; `target` is a CSS selector. How far it can stand from it: `gaPointerReach`.
 */
export default function GaPointer({ target }: { target: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const fade = useId();
  const light = useId();
  const metal = useId();
  /** Where it points now, kept between targets so it turns from one to the next. */
  const at = useRef<{ angle: number } | null>(null);
  const [aim, setAim] = useState<Aim | null>(null);

  useEffect(() => {
    const node = svg.current, host = node?.parentElement, turn = node?.querySelector<SVGGElement>(".ga-pointer-turn");
    if (!node || !host || !turn) return;
    const draw = () => { if (at.current) turn.setAttribute("transform", `rotate(${at.current.angle})`); };
    let aimed = "";
    const look = () => {
      const found = document.querySelector(target)?.getBoundingClientRect();
      const own = host.getBoundingClientRect();
      if (!found?.width || !found.height || !own.width) { aimed = ""; setAim(null); return; }
      const radius = own.width * (.5 + (parseFloat(getComputedStyle(node).getPropertyValue("--ga-orb-room")) || 0));
      const unit = own.width / HEAD;
      const dx = found.left + found.width / 2 - own.left - own.width / 2, dy = found.top + found.height / 2 - own.top - own.height / 2;
      const wanted = Math.atan2(dy, dx) * 180 / Math.PI;
      // The way is measured to the edge of what it points at, wherever it comes from.
      const edge = Math.min(Math.abs(found.width / 2 / (dx || 1)), Math.abs(found.height / 2 / (dy || 1)));
      const length = Math.round(Math.max(SHORT * unit, Math.min(LONG * unit, Math.hypot(dx, dy) * (1 - edge) - radius - (LIFT + GAP) * unit)));
      const key = [wanted, radius, length, found.left, found.top, found.width, found.height].map(Math.round).join("/");
      if (key === aimed) return;
      aimed = key;
      setAim({ radius, unit, length, left: found.left, top: found.top, width: found.width, height: found.height });
      // It comes in turning.
      const now = at.current ??= { angle: wanted - 150 };
      const step = ((wanted - now.angle) % 360 + 540) % 360 - 180;
      gsap.to(now, { angle: now.angle + step, duration: .8, ease: "power3.inOut", overwrite: true, onUpdate: draw });
      draw();
    };
    look();
    const follow = window.setInterval(look, FOLLOW_MS);
    window.addEventListener("resize", look);
    return () => { window.clearInterval(follow); window.removeEventListener("resize", look); if (at.current) gsap.killTweensOf(at.current); };
  }, [target]);

  const radius = aim?.radius ?? 0, unit = aim?.unit ?? 1, start = radius + LIFT * unit;
  // Spread from the ring to the tip, in head-sized units.
  const run = Math.max(0, (aim?.length ?? 0) / unit - (BAR + DEPTH) * PIECES[PIECES.length - 1]);
  const lit = (index: number) => ({ animationDelay: `calc(var(--ga-pointer-beat) * ${(index / PIECES.length).toFixed(3)})` });
  return <>
    <svg ref={svg} className="ga-pointer" aria-hidden="true" width="1" height="1" style={aim ? undefined : { visibility: "hidden" }}>
      <defs>
        <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={radius || 1} y2="0">
          <stop offset="0" stopOpacity="0" />
          <stop offset=".55" stopOpacity=".4" />
          <stop offset="1" stopOpacity="1" />
        </linearGradient>
        <linearGradient id={light} gradientUnits="userSpaceOnUse" x1={-(radius || 1)} y1="0" x2={radius || 1} y2="0">
          <stop className="is-core" offset="0" stopOpacity="0" />
          <stop className="is-core" offset=".22" stopOpacity=".18" />
          <stop className="is-core" offset=".5" stopOpacity=".9" />
          <stop offset="1" stopOpacity=".95" />
        </linearGradient>
        <linearGradient id={metal} x1="0" y1="0" x2="0" y2="1">
          <stop className="is-hi" offset="0" />
          <stop offset=".5" />
          <stop className="is-low" offset="1" />
        </linearGradient>
      </defs>
      <g className="ga-pointer-turn">
        <circle className="ga-pointer-light" r={radius} fill={`url(#${light})`} />
        <path className="ga-pointer-arc is-glow" d={`M 0 ${-radius} A ${radius} ${radius} 0 0 1 0 ${radius}`} stroke={`url(#${fade})`} />
        <path className="ga-pointer-arc" d={`M 0 ${-radius} A ${radius} ${radius} 0 0 1 0 ${radius}`} stroke={`url(#${fade})`} />
        <g transform={`translate(${start} 0) scale(${unit})`}>
          {PIECES.map((size, index) => <path key={index} className="ga-pointer-piece" style={lit(index)} fill={`url(#${metal})`} d={moulding(run * index / (PIECES.length - 1), size)} />)}
        </g>
      </g>
    </svg>
    {aim ? createPortal(<span className="ga-spot" aria-hidden="true" data-round={Math.abs(aim.width - aim.height) < 4 || undefined}
      style={{ left: aim.left, top: aim.top, width: aim.width, height: aim.height }} />, document.body) : null}
  </>;
}
