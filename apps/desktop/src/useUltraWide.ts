import { useEffect, useState } from "react";

/** A very wide window (an ultra-wide monitor): the game's file lays everything out at once, in three columns, with the neighbouring games peeking at the sides. */
const ULTRA_WIDE = "(min-aspect-ratio: 21/10) and (min-width: 1900px)";

export function useUltraWide(): boolean {
  const query = () => typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(ULTRA_WIDE) : null;
  const [wide, setWide] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const media = query();
    if (!media) return;
    const change = () => setWide(media.matches);
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return wide;
}
