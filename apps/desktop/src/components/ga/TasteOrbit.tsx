import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import "./taste-orbit.css";

export interface OrbitGame { id: number; name: string; image?: string }
export interface OrbitSide {
  games: OrbitGame[];
  title: string;
  /** Text of the button that opens the games that do not fit around the circle; "" when they all do. */
  more: string;
}

/** Where each of the seven places of a side is (from the center of the drawing) and where its wire meets the circle. */
const PLACES = [[398, -174, -192], [545, -111, -156], [401, -51, -60], [560, 13, 0], [409, 67, 62], [545, 139, 157], [381, 201, 209]] as const;
/** Fewer games than places are spread over the height of the circle. */
const SPREAD = [[], [3], [1, 5], [1, 3, 5], [0, 2, 4, 6], [0, 2, 3, 4, 6], [0, 1, 2, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6]];
export const ORBIT_PLACES = PLACES.length;
const RADIUS = 248, ICON = 56;

/**
 * The taste profile as an orbit: the radar in the middle, the liked games on one side and the disliked ones on the other, each
 * a small icon tied to the circle by a wire and drifting slowly. Geometry only; the colours are the page's roles.
 */
export function GaTasteOrbit({ liked, disliked, center, caption, onOpen, onMore, onHover, label }: {
  liked: OrbitSide; disliked: OrbitSide; center: ReactNode; caption: ReactNode; label: (name: string) => string;
  onOpen: (id: number) => void; onMore: () => void; onHover: (name: string) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let frame = 0;
    const drift = (time: number) => {
      svg.current?.querySelectorAll<SVGGElement>(".ga-orbit-game").forEach((node, index) => {
        const offset = 6 * Math.sin(time / (1100 + index * 47) + index * 2);
        node.setAttribute("transform", "translate(0 " + offset.toFixed(2) + ")");
        node.previousElementSibling?.setAttribute("y1", String(Number(node.dataset.y) + offset));
      });
      frame = requestAnimationFrame(drift);
    };
    frame = requestAnimationFrame(drift);
    return () => cancelAnimationFrame(frame);
  }, []);
  const activate = (action: () => void) => (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); action(); }
  };
  const side = (value: OrbitSide, name: "liked" | "disliked") => {
    const sign = name === "liked" ? -1 : 1;
    const games = value.games.slice(0, ORBIT_PLACES);
    return <g data-side={name}>
      <text className="ga-orbit-title" x={sign * 480} y={-233} textAnchor="middle">{value.title}</text>
      {games.map((game, index) => {
        const [distance, y, target] = PLACES[SPREAD[games.length][index]];
        const x = distance * sign, end = sign * Math.sqrt(RADIUS ** 2 - target ** 2);
        return <g key={game.id}>
          <line className="ga-orbit-wire" x1={x} y1={y} x2={end} y2={target} />
          <g className="ga-orbit-game" role="button" tabIndex={0} aria-label={label(game.name)} data-y={y}
            onClick={() => onOpen(game.id)} onKeyDown={activate(() => onOpen(game.id))}
            onMouseEnter={() => onHover(game.name)} onFocus={() => onHover(game.name)} onMouseLeave={() => onHover("")} onBlur={() => onHover("")}>
            <title>{game.name}</title>
            <rect x={x - ICON / 2 - 3} y={y - ICON / 2 - 3} width={ICON + 6} height={ICON + 6} rx="10" />
            {game.image ? <image href={game.image} x={x - ICON / 2} y={y - ICON / 2} width={ICON} height={ICON} preserveAspectRatio="xMidYMid slice" />
              : <text x={x} y={y} textAnchor="middle" dominantBaseline="central">{game.name.slice(0, 2).toUpperCase()}</text>}
          </g>
          <circle className="ga-orbit-dot" cx={end} cy={target} r="4" />
        </g>;
      })}
      {value.more ? <text className="ga-orbit-title ga-orbit-more" x={sign * 480} y={266} textAnchor="middle" role="button" tabIndex={0} onClick={onMore} onKeyDown={activate(onMore)}>{value.more}</text> : null}
    </g>;
  };
  return <figure className="ga-orbit">
    <div className="ga-orbit-scroll">
      <div className="ga-orbit-stage">
        <svg ref={svg} viewBox="-720 -284 1440 568">{side(liked, "liked")}{side(disliked, "disliked")}</svg>
        <div className="ga-orbit-center">{center}</div>
      </div>
    </div>
    <figcaption className="ga-orbit-caption" aria-live="polite">{caption}</figcaption>
  </figure>;
}
