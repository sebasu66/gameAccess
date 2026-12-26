/**
 * The interface keeps a readable size on big monitors (Seba, 2026-12-18: on the 4K one the text and icons got too small).
 * The window is laid out as if it were `--ga-scale-ref-w` x `--ga-scale-ref-h` CSS pixels and the whole webview is zoomed
 * to match, never below `--ga-scale-min` nor above `--ga-scale-max`: text, icons and spacing grow together. The four
 * numbers live in templates/base.css, the top style level, so every screen and flavor inherits them.
 *
 * It is the webview's own zoom (Tauri), not CSS `zoom`: with CSS zoom `100vh` and `vw` do not follow and the page overflows.
 * Windows' own scale (125 %, 150 %...) is already in `devicePixelRatio`, so it is divided out first.
 */
export interface UiScaleLimits { min: number; max: number; refWidth: number; refHeight: number }

const FALLBACK: UiScaleLimits = { min: 1, max: 1.5, refWidth: 1920, refHeight: 1080 };

/** The zoom for a window of `physicalWidth` x `physicalHeight` device pixels on a screen scaled `osScale` by Windows. */
export function uiScale(physicalWidth: number, physicalHeight: number, osScale: number, limits: UiScaleLimits = FALLBACK): number {
  if (!(physicalWidth > 0 && physicalHeight > 0 && osScale > 0)) return 1;
  const wanted = Math.min(physicalWidth / limits.refWidth, physicalHeight / limits.refHeight) / osScale;
  return Math.round(Math.min(limits.max, Math.max(limits.min, wanted)) * 20) / 20;
}

function readLimits(): UiScaleLimits {
  const style = getComputedStyle(document.documentElement);
  const number = (name: string, fallback: number) => Number.parseFloat(style.getPropertyValue(name)) || fallback;
  return { min: number("--ga-scale-min", FALLBACK.min), max: number("--ga-scale-max", FALLBACK.max), refWidth: number("--ga-scale-ref-w", FALLBACK.refWidth), refHeight: number("--ga-scale-ref-h", FALLBACK.refHeight) };
}

/** Keeps the webview's zoom right while the window or the monitor changes. Returns the undo. Does nothing outside Tauri. */
export function startUiScale(): () => void {
  let current = 1, locked = false, timer = 0, stopped = false;
  const apply = async () => {
    if (locked || stopped) return;
    // innerWidth is CSS pixels at the current zoom: physical = innerWidth * devicePixelRatio; the OS scale is what is left.
    const ratio = window.devicePixelRatio || 1;
    const next = uiScale(window.innerWidth * ratio, window.innerHeight * ratio, ratio / current, readLimits());
    if (next === current) return;
    try {
      const { getCurrentWebview } = await import("@tauri-apps/api/webview");
      await getCurrentWebview().setZoom(next);
      current = next;
      document.documentElement.dataset.uiScale = String(next);
    } catch { /* a window without the permission keeps its size */ }
  };
  const later = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void apply(), 120); };
  window.addEventListener("resize", later);
  later();
  // Recordings and checks need a fixed size: `lock(1)` puts the zoom back and holds it, `unlock()` lets it follow the window again.
  (window as unknown as { __gaUiScale?: unknown }).__gaUiScale = {
    lock: async (zoom = 1) => { locked = true; try { const { getCurrentWebview } = await import("@tauri-apps/api/webview"); await getCurrentWebview().setZoom(zoom); current = zoom; } catch { /* no permission */ } },
    unlock: () => { locked = false; later(); },
    current: () => current,
  };
  return () => { stopped = true; window.removeEventListener("resize", later); window.clearTimeout(timer); };
}
