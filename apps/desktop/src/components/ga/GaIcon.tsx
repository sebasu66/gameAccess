/**
 * Game Access's icon (docs/GUI_DESIGN.md §4.53, Seba 2026-11-19): ONE set of drawings for the whole app, so every
 * screen shows the same kind of icon instead of a mix of filled, hollow and borrowed ones.
 *
 * The drawing is used as a **mask**, not as a picture: it takes `currentColor`, so an icon reads in the mode's colour,
 * in the plan's gold or in the shell's ink without a second file. `color` and `background` set the two colours by
 * hand when the context is not enough. `ring` draws it the way the menu and the dock show it: on a disc, with a rim.
 *
 * Every drawing is normalized to one square canvas beforehand (`scripts/normalize-icons.py`), so two icons side by
 * side weigh the same however the original was generated; nothing is measured or scaled while rendering.
 *
 * Usage: `<GaIcon name="joystick" />`, `<GaIcon name="candado" ring />`, `<GaIcon name="disco" size={28} />`.
 * The name is checked at build time (`GaIconName`), so a drawing that is not in `src/assets/icons` does not compile.
 */
import type { CSSProperties } from "react";
import type { GaIconName } from "./iconNames";
import "./ga-icon.css";

/** Every drawing of the set, by name, resolved by the bundler: no fetch, no path written by hand. */
const DRAWINGS = import.meta.glob("../../assets/icons/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const BY_NAME = Object.fromEntries(Object.entries(DRAWINGS).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url])) as Record<string, string>;

export function gaIconUrl(name: GaIconName): string | undefined { return BY_NAME[name]; }

export default function GaIcon({ name, ring, size, color, background, className, label }: {
  name: GaIconName;
  /** The icon inside a disc, as the menu and the dock draw it: black disc, light drawing, rim. */
  ring?: boolean;
  /** The icon's own size in pixels; the disc grows with it. Left out, it takes the size of the text around it. */
  size?: number;
  /** The drawing's own colour. Left out, it takes the ink of whatever it sits in (`currentColor`). */
  color?: string;
  /** The disc's colour, with `ring`. Left out, the flavour's black. */
  background?: string;
  className?: string;
  /** Said out loud by a screen reader. Without it the icon is decoration and is skipped, which is the usual case. */
  label?: string;
}) {
  const url = BY_NAME[name];
  const style = {
    ...(size ? { "--ga-icon-size": `${size}px` } : {}),
    ...(color ? { "--ga-icon-ink": color } : {}),
    ...(background ? { "--ga-icon-ring-fill": background } : {}),
  } as CSSProperties;
  const classes = ["ga-icon", ring ? "ga-icon-ring" : "", className ?? ""].filter(Boolean).join(" ");
  return <span className={classes} style={Object.keys(style).length ? style : undefined} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    <i style={{ "--ga-icon-drawing": `url(${url})` } as CSSProperties} />
  </span>;
}
