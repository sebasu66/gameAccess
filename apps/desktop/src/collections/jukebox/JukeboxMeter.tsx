import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

/**
 * El puntaje del juego elegido, en el borde del dial (Seba, 2026-12-10): franjitas chatas dentro de la moldura que se
 * encienden desde abajo, en rojo, naranja o verde, y un circulito con el número que viaja con la punta de la barra.
 * Al cambiar de juego la barra sube o baja de corrido; las dos piezas siguen el mismo movimiento.
 */

/** La moldura pegada al borde del dial, con el medidor adentro, que sigue abajo como el panel de «Jugar». El elegido pasa por encima. */
export const MOLDING = { from: 75, to: 79 };
/** Franjitas chatas en el medio de la moldura. */
const METER = { from: MOLDING.from + 1.1, to: MOLDING.to - 1.3, cells: 64, gap: .36 };
/** El circulito del número, agarrado al borde; sus topes evitan que se salga de la pantalla. */
const SCORE = { at: MOLDING.to + .9, size: 3.1, lowest: 3.5, highest: 86 };
/** Cuánto tarda la barra en llegar al puntaje nuevo. */
const GLIDE_MS = 750;

const onCircle = (radius: number, degrees: number) => `${(radius * Math.cos(degrees * Math.PI / 180)).toFixed(3)} ${(-radius * Math.sin(degrees * Math.PI / 180)).toFixed(3)}`;
const cellShape = (index: number) => {
  const step = 90 / METER.cells, from = index * step + METER.gap, to = (index + 1) * step - METER.gap;
  return `M ${onCircle(METER.from, from)} L ${onCircle(METER.to, from)} A ${METER.to} ${METER.to} 0 0 0 ${onCircle(METER.to, to)} L ${onCircle(METER.from, to)} A ${METER.from} ${METER.from} 0 0 1 ${onCircle(METER.from, from)} Z`;
};
const CELLS = Array.from({ length: METER.cells }, (_, index) => cellShape(index));
const levelOf = (score: number) => score >= 80 ? "high" : score >= 50 ? "mid" : "low";

/** Va de a poco desde donde está hasta `target`, arrancando y frenando suave. Si nadie lo ve moverse, salta. */
function useGlide(target: number): number {
  const [value, setValue] = useState(0);
  const current = useRef(0);
  useEffect(() => {
    const put = (next: number) => { current.current = next; setValue(next); };
    if (typeof requestAnimationFrame === "undefined" || document.hidden || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { put(target); return; }
    const from = current.current;
    let frame = 0, start = 0;
    const step = (time: number) => {
      start ||= time;
      const part = Math.min(1, (time - start) / GLIDE_MS);
      const eased = part < .5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
      put(from + (target - from) * eased);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

/** La barra, dentro de la moldura. */
export function JukeboxMeter({ score }: { score?: number | null }) {
  const id = useId();
  const shown = useGlide(score ?? 0);
  const lit = shown / 100 * METER.cells;
  const middle = (METER.from + METER.to) / 2;
  return <g className="ga-juke-meter" data-level={shown ? levelOf(shown) : undefined} aria-hidden="true" style={{ "--ga-juke-cell-fill": `url("#${id}-cell")` } as CSSProperties}>
    {/* Adentro del medidor, para que tome el color del puntaje. */}
    <radialGradient id={`${id}-cell`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={METER.to}>
      {[METER.from / METER.to, (METER.from + (METER.to - METER.from) * .68) / METER.to, 1].map((at, index) => <stop key={index} offset={at} className={`ga-juke-gem-${index}`} />)}
    </radialGradient>
    {CELLS.map((shape, index) => <path key={index} className="ga-juke-cell" d={shape} />)}
    {shown > 0 ? <path className="ga-juke-bloom" d={`M ${onCircle(middle, 0)} A ${middle} ${middle} 0 0 0 ${onCircle(middle, shown * .9)}`} /> : null}
    {/* Las encendidas, encima; la de la punta entra de a poco. */}
    <g className="ga-juke-lights">
      {CELLS.slice(0, Math.ceil(lit)).map((shape, index) => <path key={index} className="ga-juke-light" d={shape} opacity={Math.min(1, lit - index)} />)}
    </g>
  </g>;
}

/** El número, en la punta de la barra. */
export function JukeboxScore({ score, label }: { score?: number | null; label: string }) {
  const shown = useGlide(score ?? 0);
  if (!score) return null;
  const tip = Math.min(SCORE.highest, Math.max(SCORE.lowest, shown * .9));
  return <g className="ga-juke-score" data-level={levelOf(shown)} role="img" aria-label={`${label}: ${score}%`} transform={`rotate(${-tip}) translate(${SCORE.at} 0) rotate(${tip})`}>
    <circle className="ga-juke-score-plate" r={SCORE.size} />
    <text textAnchor="middle" dominantBaseline="central">{Math.round(shown)}%</text>
  </g>;
}
