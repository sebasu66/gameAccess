/**
 * Ghost (Seba, 2026-12-06): what a screen will show once the player's AI sends its content, drawn with the real pieces and made-up
 * content, out of focus: it looks like the finished screen and nothing in it is real, so it is hidden from assistive technology,
 * cannot be focused or pressed, and only its caption is read. How blurred and how faint is the flavor's (ghost.css only lays it out).
 */
import type { ReactNode } from "react";
import "./ghost.css";

export function GaGhost({ caption, className, children }: { caption?: string; className?: string; children: ReactNode }) {
  return <figure className={className ? `ga-ghost ${className}` : "ga-ghost"}>
    {caption ? <figcaption className="ga-ghost-caption">{caption}</figcaption> : null}
    <div className="ga-ghost-body" aria-hidden="true" ref={node => { if (node) node.inert = true; }}>{children}</div>
  </figure>;
}
