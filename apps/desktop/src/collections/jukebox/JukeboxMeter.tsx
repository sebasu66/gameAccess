import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

/**
 * El puntaje del juego elegido, en el borde del dial (Seba, 2026-12-10): franjitas chatas dentro de la moldura que se
 * encienden desde abajo, en rojo, naranja o verde, y una burbuja con el número donde termina la parte encendida.
 * Al cambiar de juego la barra sube o baja de corrido; las dos piezas siguen el mismo movimiento.
 */

/** La moldura pegada al borde del dial, con el medidor adentro, que sigue abajo como el panel de «Jugar». El elegido pasa por encima. */
export const MOLDING = { from: 63, to: 67 };
/** Franjitas chatas en el medio de la moldura. */
const METER = { from: MOLDING.from + 1.1, to: MOLDING.to - 1.3, cells: 64, gap: .36 };
/**
 * El número va en una burbuja que es una pieza más de la barra: centrada en las franjitas, con la última encendida
 * pegada a ella, y la moldura se estira hacia afuera y hacia adentro para contenerla (Seba, 2026-12-10). `size` es su
 * radio, `skin` lo que la moldura sobra a su alrededor, `spread` cuántos grados a cada lado se redibuja la barra y `step` cuántos
 * grados hay del final de la barra al centro de la burbuja. Sus topes evitan que se salga de la pantalla.
 */
const SCORE = { at: (METER.from + METER.to) / 2, size: 2.8, skin: .75, spread: 6, step: 2.65, lowest: 3.4, highest: 86.4 };
/** El puntaje más bajo que marca la barra: casi todos los juegos están por encima, y así los parecidos se distinguen. */
const FLOOR = 40;
/** Hasta qué ángulo se enciende la barra: de 40 (abajo) a 100 (arriba), y nunca tan alto que la burbuja no entre después. */
const fillEnd = (shown: number) => Math.min(Math.max(0, shown - FLOOR) / (100 - FLOOR) * 90, SCORE.highest - SCORE.step);
/** Cuánto tarda la barra en llegar al puntaje nuevo. */
const GLIDE_MS = 750;
/** Dónde está la carta elegida, que sobresale del dial: en qué ángulo, cuánto abarca a cada lado y hasta dónde llega. */
export interface ChosenCard { at: number; half: number; top: number }
/** Cuántos grados ocupa la burbuja metida en el borde desde su centro: hacia arriba (la moldura) y hacia abajo (la cola). */
const REACH = { above: 4.8, below: 6 };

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

/** Las franjitas entre dos ángulos, con las encendidas hasta donde marca el puntaje. */
function Bar({ shown, from = 0, to = 90 }: { shown: number; from?: number; to?: number }) {
  const id = useId();
  const end = fillEnd(shown);
  const lit = end / 90 * METER.cells;
  const first = Math.max(0, Math.floor(from / 90 * METER.cells)), last = Math.min(METER.cells, Math.ceil(to / 90 * METER.cells));
  const middle = (METER.from + METER.to) / 2;
  return <g className="ga-juke-meter" data-level={shown ? levelOf(shown) : undefined} aria-hidden="true" style={{ "--ga-juke-cell-fill": `url("#${id}-cell")` } as CSSProperties}>
    {/* Adentro del medidor, para que tome el color del puntaje. */}
    <radialGradient id={`${id}-cell`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={METER.to}>
      {[METER.from / METER.to, (METER.from + (METER.to - METER.from) * .68) / METER.to, 1].map((at, index) => <stop key={index} offset={at} className={`ga-juke-gem-${index}`} />)}
    </radialGradient>
    {CELLS.slice(first, last).map((shape, index) => <path key={first + index} className="ga-juke-cell" d={shape} />)}
    {end > from ? <path className="ga-juke-bloom" d={`M ${onCircle(middle, Math.max(0, from))} A ${middle} ${middle} 0 0 0 ${onCircle(middle, end)}`} /> : null}
    {/* Las encendidas, encima; la de la punta entra de a poco. */}
    <g className="ga-juke-lights">
      {CELLS.slice(first, Math.min(last, Math.ceil(lit))).map((shape, index) => <path key={first + index} className="ga-juke-light" d={shape} opacity={Math.min(1, lit - first - index)} />)}
    </g>
  </g>;
}

/** La barra, dentro de la moldura. */
export function JukeboxMeter({ score }: { score?: number | null }) {
  return <Bar shown={useGlide(score ?? 0)} />;
}

/**
 * La moldura, blanda, alrededor de la burbuja: por afuera y por adentro copia de cerca su forma redonda y vuelve a la
 * franja con una curva corta. Devuelve el relleno y sus dos filos.
 */
function stretched(): { skin: string; outer: string; inner: string } {
  const c = SCORE.at, reach = SCORE.size + SCORE.skin;
  // Hasta qué ángulo del círculo se lo acompaña, y dónde empieza a despegarse la franja a cada lado.
  const turn = 42 * Math.PI / 180, ease = 1.2, from = reach + 1.5;
  const across = reach * Math.cos(turn), along = reach * Math.sin(turn);
  const side = (rim: number, way: 1 | -1) => {
    const foot = Math.sqrt(rim * rim - from * from);
    const join = c + way * across, bend = join - way * ease * Math.sin(turn), reachY = along + ease * Math.cos(turn);
    const sweep = way > 0 ? 1 : 0;
    return {
      path: `M ${foot} ${-from} C ${rim} ${-from + 1.1} ${bend} ${-reachY} ${join} ${-along} A ${reach} ${reach} 0 0 ${sweep} ${join} ${along} C ${bend} ${reachY} ${rim} ${from - 1.1} ${foot} ${from}`,
      // El mismo filo recorrido al revés, para cerrar la figura.
      back: `L ${foot} ${from} C ${rim} ${from - 1.1} ${bend} ${reachY} ${join} ${along} A ${reach} ${reach} 0 0 ${1 - sweep} ${join} ${-along} C ${bend} ${-reachY} ${rim} ${-from + 1.1} ${foot} ${-from} Z`,
    };
  };
  const outer = side(MOLDING.to - .1, 1), inner = side(MOLDING.from + .1, -1);
  return { outer: outer.path, inner: inner.path, skin: `${outer.path} ${inner.back}` };
}
const GOO = stretched();
/** Cuánto mide cada franjita, en grados, contando su separación. */
const CELL = 90 / METER.cells;
/**
 * La burbuja y el final de la barra son una sola forma: una gota cuya cola, del ancho de las franjitas, sigue la curva
 * del dial y termina recta justo donde termina una de ellas. `seat` es el ángulo del centro de la gota.
 */
function drop(seat: number): string {
  const { at, size } = SCORE, half = (METER.to - METER.from) / 2;
  // La cola llega hasta el final de la última franjita entera que queda fuera de la burbuja.
  const tail = Math.max(4.2, seat - Math.max(0, Math.floor((seat - 4.2) / CELL) * CELL - METER.gap));
  const polar = (radius: number, degrees: number) => `${(radius * Math.cos(degrees * Math.PI / 180)).toFixed(3)} ${(radius * Math.sin(degrees * Math.PI / 180)).toFixed(3)}`;
  // Dónde la cola se une al círculo, a cada lado.
  const side = size * .766, low = size * .643, pull = .9;
  return `M ${polar(at + half, tail)} C ${polar(at + half, tail * .55)} ${at + side - pull * .643} ${low + pull * .766} ${at + side} ${low} A ${size} ${size} 0 1 0 ${at - side} ${low} C ${at - side + pull * .643} ${low + pull * .766} ${polar(at - half, tail * .55)} ${polar(at - half, tail)} Z`;
}
/** Afuera del dial, la misma burbuja es una gota que apunta hacia la barra. */
function pointer(at: number, to: number): string {
  const x = at - SCORE.size * .82, y = SCORE.size * .574;
  return `M ${to} 0 L ${x} ${-y} A ${SCORE.size} ${SCORE.size} 0 1 1 ${x} ${y} Z`;
}

/** El número, en su burbuja, donde termina la barra. */
export function JukeboxScore({ score, label, chosen }: { score?: number | null; label: string; chosen: ChosenCard }) {
  const shown = useGlide(score ?? 0);
  const id = useId();
  if (!score) return null;
  const end = fillEnd(shown);
  const seat = Math.max(SCORE.lowest, end + SCORE.step);
  // Solo donde la taparía la carta elegida, la burbuja sale del borde como una gota aparte. Es de una forma o de la
  // otra: a medias se verían las dos encimadas.
  const over = seat > chosen.at;
  const out = Math.abs(seat - chosen.at) < chosen.half + (over ? REACH.below : REACH.above);
  const tip = out ? Math.max(SCORE.lowest, end) : seat;
  const at = out ? chosen.top + SCORE.size + 1.2 : SCORE.at;
  // Apunta al borde de la carta si la barra termina detrás de ella; si no, a la barra misma.
  const point = Math.abs(tip - chosen.at) <= chosen.half ? chosen.top - .2 : MOLDING.to - .4;
  // Las franjitas que se redibujan junto a la burbuja nunca pisan la carta, que está por encima de la barra.
  const edge = chosen.half + CELL;
  const from = Math.max(tip - SCORE.spread - 1, over ? chosen.at + edge : 0);
  const to = Math.min(tip + SCORE.spread + 1, over ? 90 : chosen.at - edge);
  return <g className="ga-juke-score" data-level={levelOf(shown)} role="img" aria-label={`${label}: ${score}%`} transform={`rotate(${-tip})`} style={{ "--ga-juke-ball": `url("#${id}-ball")` } as CSSProperties}>
    {/* El mismo relleno que las franjitas, con el brillo a la misma altura, para que no se note la unión. */}
    <radialGradient id={`${id}-ball`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={SCORE.at + SCORE.size}>
      {[SCORE.at - SCORE.size, METER.from + (METER.to - METER.from) * .68, SCORE.at + SCORE.size].map((radius, index) => <stop key={index} offset={radius / (SCORE.at + SCORE.size)} className={`ga-juke-gem-${index}`} />)}
    </radialGradient>
    {out ? <path className="ga-juke-score-plate" d={pointer(at, point)} /> : <>
      <path className="ga-juke-goo" d={GOO.skin} />
      <path className="ga-juke-neon" d={GOO.outer} />
      <path className="ga-juke-molding-in" d={GOO.inner} />
      {/* La barrita no se estira: sus franjitas siguen igual por encima. */}
      <g transform={`rotate(${tip})`}><Bar shown={shown} from={from} to={to} /></g>
      <path className="ga-juke-score-plate" d={drop(seat)} />
    </>}
    <g transform={`translate(${at} 0) rotate(${tip})`}>
      <text textAnchor="middle" dominantBaseline="central">{Math.round(shown)}%</text>
    </g>
  </g>;
}
