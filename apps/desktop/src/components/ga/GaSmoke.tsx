/**
 * THE way to show something on the smoke (docs/GUI_DESIGN.md §4.34): the same call from everywhere.
 * - Declarative: `<GaSmoke label onClose>…</GaSmoke>`.
 * - Imperative: `const smoke = showSmoke({ label, content: close => <…/> }); smoke.close();`.
 * smokeStage.ts keeps the stack: the content is always over the smoke, the newest dialog is on top and pushes the one
 * below it away (it comes back when the top one closes). Here: Esc closes only the top one, a click on the smoke too,
 * Tab stays inside, the focus goes to `data-autofocus` and comes back where it was. aria-modal="true", so the shortcuts
 * that ask for [aria-modal="true"] keep working.
 */
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { focusableDialogElements, nextDialogFocusIndex } from "../../dialogFocus";
import { isTopSmokeSurface } from "./smokeStage";
import "./smoke.css";

export interface GaSmokeProps { label: string; onClose: () => void; className?: string; children: ReactNode }

export function GaSmoke({ label, onClose, className, children }: GaSmokeProps) {
  const body = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const first = body.current?.querySelector<HTMLElement>("[data-autofocus]") ?? (body.current ? focusableDialogElements(body.current)[0] : undefined);
    first?.focus({ preventScroll: true });
    // First in line, so the screen behind does not take the key too; and only the dialog on top answers.
    const key = (event: KeyboardEvent) => {
      if (!body.current || !isTopSmokeSurface(body.current) || body.current.closest("[inert]")) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (!event.repeat) close.current(); return; }
      if (event.key !== "Tab") return;
      const elements = focusableDialogElements(body.current);
      event.preventDefault();
      if (elements.length) elements[nextDialogFocusIndex(elements.indexOf(document.activeElement as HTMLElement), elements.length, event.shiftKey)]?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("keydown", key, true); if (before?.isConnected) before.focus?.({ preventScroll: true }); };
  }, []);
  const outside = (event: MouseEvent) => { if (!body.current?.contains(event.target as Node)) onClose(); };
  return createPortal(<div className={className ? `ga-smoke ${className}` : "ga-smoke"} role="dialog" aria-modal="true" aria-label={label} onClick={outside}><div ref={body} className="ga-smoke-body">{children}</div></div>, document.body);
}

export interface ShowSmokeOptions { label: string; className?: string; content: (close: () => void) => ReactNode; onClose?: () => void }

/** Opens a dialog on the smoke from code (no component of its own needed). `close()` is safe to call twice. */
export function showSmoke({ label, className, content, onClose }: ShowSmokeOptions): { close: () => void } {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true; onClose?.();
    root.unmount(); host.remove();
  };
  root.render(<GaSmoke label={label} className={className} onClose={close}>{content(close)}</GaSmoke>);
  return { close };
}
