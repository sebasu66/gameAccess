/**
 * A sheet over the whole window (Seba, 2026-11-18; docs/GUI_DESIGN.md §4.46): the same overlay as the wizard —the
 * window dims behind it and the smoke takes it— but with its content **centred** instead of filling the height, for
 * what is said once and answered once (how auto-compression works and how often it runs). It has no frame of its own:
 * it grows sideways and upwards as its content grows, and never taller than the window.
 *
 * One `ga-close` and Escape, as every overlay.
 *
 * **Every sheet looks the same without its own CSS** (Seba, 2026-12-05): it takes the general look of the app (the
 * manager's `ga-sys` flavor is only for screens of the manager, which pass it as `className`), the head is title over lead, the body is a column of `GaChoice`/`ga-stack` blocks (name above, control below)
 * and the actions sit **at the start** of the foot, under the content. A screen only adds what is its own.
 */
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../../dialogFocus";
import { useI18n } from "../../i18n";
import { GaClose } from "./Buttons";
import "./sheet.css";

export default function GaSheet({ title, eyebrow, lead, onClose, actions, children, className, docked, noClose }: {
  /** Docked: a panel at the side that leaves the screen live beside it (no dimming), for what is edited while looking at it. */ docked?: boolean;
  /** Its buttons already say how to leave (Cancel): no cross. Escape still calls `onClose`. */ noClose?: boolean;
  title: string; eyebrow?: string; lead?: ReactNode; onClose: () => void; actions?: ReactNode; children?: ReactNode;
  /** A class for the whole overlay, so a screen's look (its font scope) reaches the portal. */ className?: string;
}) {
  const { t } = useI18n();
  const latest = useRef(onClose);
  latest.current = onClose;
  const escape = useCallback(() => latest.current(), []);
  const ref = useDialogFocus(escape);
  // A docked sheet takes a column of the window: the screen behind makes room (sheet.css) and refits to what is left.
  useEffect(() => {
    if (!docked) return;
    document.documentElement.classList.add("ga-has-sheet-dock");
    window.dispatchEvent(new Event("resize"));
    return () => { document.documentElement.classList.remove("ga-has-sheet-dock"); window.dispatchEvent(new Event("resize")); };
  }, [docked]);
  // Docked: not a dialog (no smoke, no dimming, no focus trap): a column of the window beside the live screen.
  useEffect(() => {
    if (!docked) return;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.repeat) latest.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [docked]);
  const head = <header className="ga-midsheet-head">
    <div className="ga-midsheet-titles">
      {eyebrow ? <span className="ga-midsheet-eyebrow">{eyebrow}</span> : null}
      <h2 className="ga-midsheet-title">{title}</h2>
    </div>
    {noClose ? null : <GaClose label={t("close")} onClick={onClose} />}
  </header>;
  if (docked) return createPortal(
    <aside className={["ga-sheet-dock", className].filter(Boolean).join(" ")} aria-label={title}>
      {head}
      {lead ? <p className="ga-midsheet-lead">{lead}</p> : null}
      <div className="ga-midsheet-body">{children}</div>
      {actions ? <div className="ga-midsheet-foot">{actions}</div> : null}
    </aside>,
    document.body);
  return createPortal(
    <div className={["ga-overlay-root ga-midsheet-root", className].filter(Boolean).join(" ")} role="presentation">
      <section ref={ref} className="ga-overlay-dialog ga-midsheet-panel" role="dialog" aria-modal="true" aria-label={title}>
        {head}
        {lead ? <p className="ga-midsheet-lead">{lead}</p> : null}
        <div className="ga-midsheet-body">{children}</div>
        {actions ? <div className="ga-midsheet-foot">{actions}</div> : null}
      </section>
    </div>,
    document.body);
}
