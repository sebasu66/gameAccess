import "./hold-interface.css";

/** Unless the caller says otherwise, the interface is never held longer than this. */
const LONGEST_MS = 2500;

/**
 * Holds the interface while a short animation plays (Seba, 2026-12-15): the like's gold and the dislike's burn, a deck
 * opening or closing, a genre of the hive opening. If the player scrolled or went to another page meanwhile, what moves
 * would be left half drawn.
 * A clear layer over everything takes the clicks, and the wheel and the keys do nothing until `release` is called (or,
 * as a guard, after `longestMs`).
 */
export function holdInterface(longestMs = LONGEST_MS): () => void {
  const layer = document.createElement("div");
  layer.className = "ga-ui-hold"; layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  const stop = (event: Event) => { event.preventDefault(); event.stopPropagation(); };
  const options = { capture: true, passive: false } as const;
  window.addEventListener("wheel", stop, options);
  window.addEventListener("touchmove", stop, options);
  window.addEventListener("keydown", stop, options);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    window.clearTimeout(guard);
    layer.remove();
    window.removeEventListener("wheel", stop, options);
    window.removeEventListener("touchmove", stop, options);
    window.removeEventListener("keydown", stop, options);
  };
  const guard = window.setTimeout(release, longestMs);
  return release;
}
