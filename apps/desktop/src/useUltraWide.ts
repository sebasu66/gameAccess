import { useEffect, useState } from "react";

/** A very wide window (an ultra-wide monitor): the game's file lays everything out at once, in three columns, with the neighbouring games peeking at the sides. */
const ULTRA_WIDE = "(min-aspect-ratio: 21/10) and (min-width: 1900px)";

export function useMediaQuery(rule: string): boolean {
  const query = () => typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(rule) : null;
  const [matches, setMatches] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const media = query();
    if (!media) return;
    const change = () => setMatches(media.matches);
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [rule]); // eslint-disable-line react-hooks/exhaustive-deps
  return matches;
}

export const useUltraWide = (): boolean => useMediaQuery(ULTRA_WIDE);
