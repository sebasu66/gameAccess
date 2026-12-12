import type { HTMLAttributes, ReactNode } from "react";
import "./balloon.css";

/** Where the head stands, seen from the balloon: the tail goes towards it. */
export type GaBalloonTail = "left" | "right" | "up" | "down" | "down-mid" | "down-end";

/**
 * The companion's comic balloon (docs/GUI_DESIGN.md §4.63, Seba 2026-12-07): a faint light panel with only its corners
 * marked. Two kinds: `speech`, with an arrow to the head, when it talks to the player; `thought`, with two loose little
 * pieces, only while it is running functions. Its width is `--ga-balloon-w`. Inside go `.ga-balloon-title`,
 * `.ga-balloon-text` and `.ga-balloon-ask`; the answers to a question (GaYesNo) float under it.
 */
export default function GaBalloon({ kind, tail = "left", answers, className, children, ...rest }:
  HTMLAttributes<HTMLDivElement> & { kind: "speech" | "thought"; tail?: GaBalloonTail; answers?: ReactNode }) {
  return <div {...rest} className={className ? `ga-balloon ${className}` : "ga-balloon"} data-kind={kind} data-tail={tail}>
    <div className="ga-balloon-panel">
      <div className="ga-balloon-body">{children}</div>
      <span className="ga-balloon-tail" aria-hidden="true" />
      {kind === "thought" ? <span className="ga-balloon-tail" aria-hidden="true" /> : null}
    </div>
    {answers ? <div className="ga-balloon-answers">{answers}</div> : null}
  </div>;
}
