import { useEffect, useState } from "react";
import { Minus, Square, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "./i18n";

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export default function WindowChrome() {
  const [maximized, setMaximized] = useState(false);
  const { t } = useI18n();

  useEffect(() => {
    if (!isTauri()) return;
    const appWindow = getCurrentWindow();
    // Kept up to date: the window also changes size from the keyboard, the taskbar, or when a game ends.
    let stop: (() => void) | undefined, live = true;
    const refresh = () => void appWindow.isMaximized().then(value => { if (live) setMaximized(value); }).catch(() => undefined);
    refresh();
    void appWindow.onResized(refresh).then(dispose => { if (live) stop = dispose; else dispose(); }).catch(() => undefined);
    return () => { live = false; stop?.(); };
  }, []);

  if (!isTauri()) return null;

  const appWindow = getCurrentWindow();
  // The drag starts only when the pointer moves with the button held. Starting it on the mouse down itself hands the
  // click to Windows' own move loop, which swallows the second click of a double click; and the `data-tauri-drag-region`
  // attribute made Tauri toggle the maximize by itself on top of ours (it went big and came back at once).
  const press = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as Element).closest("button")) return;
    if (event.detail >= 2) { event.preventDefault(); void toggleMaximize(); return; }
    const from = { x: event.screenX, y: event.screenY };
    const move = (next: MouseEvent) => {
      if (!(next.buttons & 1)) { stop(); return; }
      if (Math.hypot(next.screenX - from.x, next.screenY - from.y) < 4) return;
      stop();
      void appWindow.startDragging();
    };
    const stop = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", stop); };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", stop);
  };
  // Native (window_fit.rs): a window left small by a game that changed the resolution is maximized properly, instead
  // of being "restored" by the first click.
  const toggleMaximize = async () => {
    setMaximized(await invoke<boolean>("window_toggle_maximize").catch(async () => { await appWindow.toggleMaximize(); return appWindow.isMaximized(); }));
  };

  const maximizeLabel = maximized ? t("restore") : t("maximize");
  return (
    <div role="toolbar" aria-label={t("windowControls")} className="window-chrome" onMouseDown={press}>
      <div className="window-drag-space" aria-hidden="true" />
      <div className="window-controls">
        <button type="button" aria-label={t("minimize")} title={t("minimize")} onClick={() => void appWindow.minimize()}><Minus size={15} /></button>
        <button type="button" aria-label={maximizeLabel} title={maximizeLabel} onClick={() => void toggleMaximize()}><Square size={12} /></button>
        <button type="button" className="window-close" aria-label={t("close")} title={t("close")} onClick={() => void appWindow.close()}><X size={16} /></button>
      </div>
    </div>
  );
}
