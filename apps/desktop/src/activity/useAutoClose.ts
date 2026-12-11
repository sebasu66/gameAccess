import { useEffect, useRef, type RefObject } from "react";
import { SCREEN_CHANGE_EVENT } from "../appScreen";

/** How long the column stays with the pointer away from it. */
export const IDLE_CLOSE_MS = 20_000;
/** How close to the column still counts as being on it. */
const NEAR_PX = 96;

/**
 * The notices' column closes by itself (Seba, 2026-12-10): after 20 seconds with the pointer away from it, or as soon as
 * the player goes anywhere else, whichever comes first. The bell is left out: it opens and closes the column itself.
 */
export function useAutoClose(parts: Array<RefObject<HTMLElement>>, close: (() => void) | undefined): void {
  const latest = useRef({ parts, close });
  latest.current = { parts, close };
  useEffect(() => {
    let timer = 0;
    const away = () => { if (!timer) timer = window.setTimeout(() => latest.current.close?.(), IDLE_CLOSE_MS); };
    const here = () => { window.clearTimeout(timer); timer = 0; };
    const elements = () => latest.current.parts.map(part => part.current).filter((item): item is HTMLElement => Boolean(item));
    const own = (target: EventTarget | null) => target instanceof Element
      && (Boolean(target.closest(".ga-nav-status-bell")) || elements().some(item => item.contains(target)));
    const move = (event: PointerEvent) => {
      const near = elements().some(item => {
        const box = item.getBoundingClientRect();
        return event.clientX >= box.left - NEAR_PX && event.clientX <= box.right + NEAR_PX && event.clientY >= box.top - NEAR_PX && event.clientY <= box.bottom + NEAR_PX;
      });
      if (near) here(); else away();
    };
    const press = (event: PointerEvent) => { if (!own(event.target)) latest.current.close?.(); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape" || (event.key === "Enter" && !own(event.target))) latest.current.close?.(); };
    const navigated = () => latest.current.close?.();
    away(); // opened and left alone
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener(SCREEN_CHANGE_EVENT, navigated);
    return () => {
      here();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener(SCREEN_CHANGE_EVENT, navigated);
    };
  }, []);
}
