/**
 * Every dialog on the smoke is modal (Seba, 2026-12-10; docs/GUI_DESIGN.md §4.34). One place for all of them: the
 * smoke stage says which one is on top and, while there is one,
 * - everything else is `inert`: no click, no focus, no Tab reaches what is behind;
 * - the focus cannot stay outside: coming back with Alt+Tab, or after the focused button went away, it returns to the
 *   dialog itself (not to a button, so a stray Enter presses nothing);
 * - a key pressed with the focus outside never reaches the page; Escape is handed to the dialog, which goes back.
 */

/** What still works over a dialog: the window's own buttons, the notices and the controller's keyboard. */
const ALWAYS = ".window-chrome, .ga-notice, .ga-toasts, .ga-catalog-notices, .ga-pad-keyboard-backdrop, .ga-smoke-stage";
/** What a dialog itself puts on the body: its menus, lists, and a question asked over it. */
const OWN_PORTALS = "[data-radix-popper-content-wrapper], [role='menu'], [role='listbox'], [role='tooltip'], [role='alertdialog']:not(.ga-dialog):not(.ga-overlay-dialog)";

let top: HTMLElement | null = null;
/** Where the focus was before the first dialog, to give it back when the last one closes. */
let opener: HTMLElement | null = null;
const held = new Set<HTMLElement>();

const ownPortals = () => Array.from(document.body.children).filter(element => element.matches(OWN_PORTALS)) as HTMLElement[];
const inside = (node: Node) => Boolean(top?.contains(node)) || ownPortals().some(portal => portal.contains(node))
  || (node instanceof Element && Boolean(node.closest(ALWAYS)));

function hold(element: HTMLElement) {
  if (element === top || element.matches(ALWAYS) || element.matches("script, style, link")) return;
  if (element.parentElement === document.body && element.matches(OWN_PORTALS)) return;
  // It holds the dialog, or something that must keep working: only the rest of it is held.
  if (element.contains(top) || element.querySelector(ALWAYS)) { for (const child of element.children) hold(child as HTMLElement); return; }
  if (!element.inert) { element.inert = true; held.add(element); }
}

/** The focus goes to the dialog when it is nowhere the dialog can be used from. */
function claimFocus() {
  if (!top || ownPortals().some(portal => portal.matches("[role='alertdialog']"))) return;
  const active = document.activeElement;
  if (active && active !== document.body && active !== document.documentElement && inside(active)) return;
  if (!top.hasAttribute("tabindex")) top.tabIndex = -1;
  top.focus({ preventScroll: true });
}

/** Called by the smoke stage after every change: `next` is the dialog on top, or null when none is open. */
export function holdModal(next: HTMLElement | null): void {
  const had = top !== null;
  top = next;
  for (const element of held) element.inert = false;
  held.clear();
  if (top) {
    for (const child of document.body.children) hold(child as HTMLElement);
    claimFocus();
  } else if (had && document.activeElement === document.body && opener?.isConnected) {
    opener.focus({ preventScroll: true });
  }
}

/** Once, before any dialog listens to the keyboard: these run first. */
export function startModalGuard(dialogs: string): void {
  window.addEventListener("focusin", event => {
    if (!top && event.target instanceof HTMLElement && !event.target.closest(dialogs)) opener = event.target;
  }, true);
  window.addEventListener("keydown", event => {
    if (!top || (event.target instanceof Node && inside(event.target))) return;
    // The system's and the app's own combinations (Alt+Tab, Ctrl+…, F11) are not for the page behind.
    if (event.altKey || event.ctrlKey || event.metaKey || /^F\d+$/.test(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    claimFocus();
    if (event.key === "Escape" && !event.repeat) document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  }, true);
  // The window is back (Alt+Tab, a folder or a file dialog closed).
  window.addEventListener("focus", () => window.setTimeout(claimFocus, 0));
}
