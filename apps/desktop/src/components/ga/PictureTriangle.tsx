/** A triangle in two pieces (a black base and a lit face over it) with a little moulding; `down` turns it over. */
export default function PictureTriangle({ down, side }: { down?: boolean; side?: "left" | "right" }) {
  return <svg className={side ? `ga-tri is-${side}` : down ? "ga-tri is-down" : "ga-tri"} viewBox="0 0 44 30" aria-hidden="true" focusable="false">
    <polygon className="ga-tri-base" points="2,29 22,1 42,29" strokeWidth="1" />
    <polygon className="ga-tri-face" points="10,26 22,9 34,26" />
    <polygon className="ga-tri-shade" points="22,9 34,26 22,26" />
    <path className="ga-tri-mold" d="M5 29H13M31 29H39M22 3.5V6" strokeWidth="1.6" strokeLinecap="round" />
    <path className="ga-tri-mold" d="M15.5 21.5 22 13.5 28.5 21.5" strokeWidth="1" fill="none" />
  </svg>;
}
