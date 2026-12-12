import "./megaphone.css";

/** Megáfono ilustrado (Seba): cuanto más suena el nivel, más grande y con más estallidos; en 0 va tachado. */
export default function Megaphone({ level }: { level: 0 | 1 | 2 }) {
  return <svg className="ga-megaphone" data-level={level} viewBox="0 0 96 72" aria-hidden="true">
    <g transform="rotate(-12 40 38)">
      <path className="grip" d="M24 45l7 21a4 4 0 0 0 5 2.500l4-1.500a4 4 0 0 0 2.500-5L37 45z" />
      <path className="body" d="M14 27h12L58 9v54L26 47H14a5 5 0 0 1-5-5V32a5 5 0 0 1 5-5z" />
      <path className="shine" d="M27 31l27-15" />
      <rect className="band" x="23" y="26" width="7" height="22" rx="2" />
      <rect className="cap" x="3" y="31" width="7" height="12" rx="3" />
      <ellipse className="mouth" cx="58" cy="36" rx="8" ry="28" />
      <ellipse className="throat" cx="59" cy="36" rx="3" ry="15" />
    </g>
    {level === 0 ? <path className="cross" d="M72 22l18 18M90 22L72 40" /> : <g className="burst">
      <path d="M72 26l10-4M73 37h11" />
      {level === 2 ? <path d="M70 15l8-10M72 48l11 6M86 14l7-5M88 31l7-1M87 44l7 2" /> : null}
    </g>}
  </svg>;
}

