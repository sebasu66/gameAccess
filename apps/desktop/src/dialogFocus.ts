import { useEffect, useRef } from "react";
import { isManagedBySmoke, isTopSmokeSurface } from "./components/ga/smokeStage";

export function focusableDialogElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(
    "summary, button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex='-1'])",
  )).filter((element) => {
    const closed = element.closest("details:not([open])");
    return !element.hasAttribute("hidden") && element.getAttribute("aria-hidden") !== "true"
      && (!closed || (element.tagName === "SUMMARY" && element.parentElement === closed));
  });
}

export function nextDialogFocusIndex(current: number, count: number, backwards: boolean): number {
  if (count <= 0) return -1;
  const safe = current >= 0 ? current : 0;
  return (safe + (backwards ? -1 : 1) + count) % count;
}

export function useDialogFocus(onEscape: () => void) {
  const dialogRef = useRef<HTMLElement>(null);
  // The focus goes back to where it was when the dialog closes (once, not on every re-render).
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => { if (before && before.isConnected) before.focus?.({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const initial = dialog.querySelector<HTMLElement>("[data-dialog-initial]") ?? focusableDialogElements(dialog)[0];
    initial?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) onEscape();
        return;
      }
      if (event.key !== "Tab") return;
      const elements = focusableDialogElements(dialog);
      if (!elements.length) {
        event.preventDefault();
        return;
      }
      const current = elements.indexOf(document.activeElement as HTMLElement);
      const next = nextDialogFocusIndex(current, elements.length, event.shiftKey);
      event.preventDefault();
      elements[next]?.focus({ preventScroll: true });
    };
    // Esc must also work after clicking an empty part of the screen (focus left the dialog).
    const onOutsideEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat || event.defaultPrevented) return;
      if (event.target instanceof Node && dialog.contains(event.target)) return;
      const open = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      // Only the dialog on top of the smoke closes: the stack knows who that is, the page order is the fallback.
      if (isManagedBySmoke(dialog) ? !isTopSmokeSurface(dialog) : open[open.length - 1] !== dialog) return;
      event.preventDefault();
      onEscape();
    };
    dialog.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("keydown", onOutsideEscape);
    return () => {
      dialog.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("keydown", onOutsideEscape);
    };
  }, [onEscape]);
  return dialogRef;
}
