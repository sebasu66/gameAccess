import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { useI18n } from "./i18n";
import { gsap } from "./motion/gsap";

/**
 * One genre as **one row** that runs to the right (the grid grouped by genre, Seba 2026-12-02): all its games in the same
 * row, the sideways wheel moves it, and two buttons carry it a whole screen of cards at a time with an animation (never a jump).
 * The buttons only show when there is more to the side. The scroll is read on a frame, not on every event.
 */
export default function LibraryStrip({ title, style, onKeyDown, children }: { title: string; style: CSSProperties; onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void; children: ReactNode }) {
  const { t } = useI18n();
  const strip = useRef<HTMLDivElement>(null);
  const tween = useRef<gsap.core.Tween | null>(null);
  const [more, setMore] = useState({ before: false, after: false });

  const read = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    const before = el.scrollLeft > 2, after = el.scrollLeft < el.scrollWidth - el.clientWidth - 2; // i18n-ignore: comparison, not text
    setMore(was => (was.before === before && was.after === after ? was : { before, after }));
  }, []);
  useEffect(() => {
    const el = strip.current;
    if (!el) return undefined;
    let frame = 0;
    const later = () => { if (!frame) frame = window.requestAnimationFrame(() => { frame = 0; read(); }); };
    read();
    el.addEventListener("scroll", later, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(later);
    observer?.observe(el);
    return () => { el.removeEventListener("scroll", later); observer?.disconnect(); window.cancelAnimationFrame(frame); tween.current?.kill(); };
  }, [read, children]);

  /** As many cards as are showing now, to the side the button points to. */
  const page = (direction: 1 | -1) => {
    const el = strip.current;
    const first = el?.querySelector<HTMLElement>(".ga-bento-slot");
    if (!el || !first) return;
    const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0, pitch = first.getBoundingClientRect().width + gap;
    const shown = Math.max(1, Math.floor((el.clientWidth + gap) / pitch));
    const to = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, Math.round(el.scrollLeft / pitch) * pitch + direction * shown * pitch));
    tween.current?.kill();
    // The magnet that settles the cards by hand would fight the animation: off while it runs.
    el.style.scrollSnapType = "none";
    tween.current = gsap.to(el, { scrollLeft: to, duration: 0.7, ease: "power2.inOut", onComplete: () => { el.style.scrollSnapType = ""; tween.current = null; } });
  };

  return <div className="ga-bento-stripwrap" style={style}>
    <div ref={strip} className="ga-bento-strip" role="group" aria-label={title} onKeyDown={onKeyDown}>{children}</div>
    {more.before ? <button type="button" className="ga-bento-strip-arrow" data-side="before" aria-label={t("stripPrev")} onClick={() => page(-1)}><ChevronLeft size={18} aria-hidden="true" /></button> : null}
    {more.after ? <button type="button" className="ga-bento-strip-arrow" data-side="after" aria-label={t("stripNext")} onClick={() => page(1)}><ChevronRight size={18} aria-hidden="true" /></button> : null}
  </div>;
}
