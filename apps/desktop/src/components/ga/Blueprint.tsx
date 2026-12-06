/**
 * Blueprint (Seba, 2026-12-06): the outline of what a screen will show once the player's AI sends its content. Dashed
 * boxes with a small label, on a drawing-paper grid; nothing in it is real, so it is hidden from assistive technology
 * and only its caption is read. The look is the flavor's (blueprint.css only lays it out).
 */
import type { CSSProperties, ReactNode } from "react";
import "./blueprint.css";

type Span = CSSProperties & Record<`--${string}`, string | number>;

/** The drawing: a caption (the only readable part) and the paper the boxes are drawn on. */
export function GaBlueprint({ caption, className, children }: { caption: string; className?: string; children: ReactNode }) {
  return <figure className={className ? `ga-blueprint ${className}` : "ga-blueprint"}>
    <figcaption className="ga-blueprint-caption">{caption}</figcaption>
    <div className="ga-blueprint-paper" aria-hidden="true">{children}</div>
  </figure>;
}

/** One dashed box with its label in the corner. `tone` marks the good and the bad of a report like the real panel does. */
export function GaBlueprintBox({ label, tone, className, style, children }: { label: string; tone?: "good" | "bad"; className?: string; style?: Span; children?: ReactNode }) {
  return <div className={className ? `ga-blueprint-box ${className}` : "ga-blueprint-box"} data-tone={tone} style={style}>
    <span className="ga-blueprint-label">{label}</span>
    {children}
  </div>;
}

/** Lines of text as bars (long, medium, short). */
export function GaBlueprintLines({ sizes = ["l", "l", "s"] }: { sizes?: ReadonlyArray<"l" | "m" | "s"> }) {
  return <div className="ga-blueprint-lines">{sizes.map((size, index) => <i key={index} data-size={size} />)}</div>;
}

/** Small pills (tags, buttons) as outlines. */
export function GaBlueprintPills({ count = 3 }: { count?: number }) {
  return <div className="ga-blueprint-pills">{Array.from({ length: count }, (_, index) => <i key={index} />)}</div>;
}
