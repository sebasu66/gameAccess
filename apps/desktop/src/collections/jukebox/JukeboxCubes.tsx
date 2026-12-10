import { useEffect, type CSSProperties } from "react";
import { corsOf } from "./jukeboxLoad";

const COLS = 20, ROWS = 12;
/** Cuánto tarda la ola en llegar a la otra punta, y cuánto tarda cada cubito en asentarse. */
const WAVE = 950, CUBE = 450;
const FAR = Math.hypot(COLS - 1, ROWS - 1);
/** Cada cubito es una ventanita a la imagen entera, y sale más tarde cuanto más lejos está de la esquina del dial. */
const TILES = Array.from({ length: COLS * ROWS }, (_, index) => {
  const col = index % COLS, row = Math.floor(index / COLS);
  return { index, col, row, delay: Math.round(Math.hypot(col, ROWS - 1 - row) / FAR * WAVE) };
});

/** La imagen del juego armándose en cubitos, en una ola circular que nace detrás del dial. */
export default function JukeboxCubes({ source, style, onDone }: { source: string; style?: CSSProperties; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, WAVE + CUBE);
    return () => clearTimeout(timer);
  }, [source]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="ga-juke-cubes" style={style} aria-hidden="true">
    {TILES.map(({ index, col, row, delay }) => <span key={index} style={{ left: `${col / COLS * 100}%`, top: `${row / ROWS * 100}%`, width: `${100 / COLS}%`, height: `${100 / ROWS}%`, animationDelay: `${delay}ms` }}>
      <img crossOrigin={corsOf(source)} src={source} alt="" draggable={false} style={{ "--col": col, "--row": row } as CSSProperties} />
    </span>)}
  </div>;
}
