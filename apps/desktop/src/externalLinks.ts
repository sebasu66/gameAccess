/**
 * The one way Game Access opens a web page: in the player's own browser. The app's window ignores `window.open` and
 * `target="_blank"`, so every button calls `openWebPage` and `startExternalLinks` does the same for any link, also
 * those inside a text that came from outside. Only http and https (checked again in `open_web_page`).
 */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { translate } from "./i18n";
import { notify } from "./toasts";

/** The full address, or null when it is not a web page outside the app. */
export function webAddress(value: string): string | null {
  if (!/^https?:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.origin === window.location.origin ? null : url.href;
  } catch { return null; }
}

export async function openWebPage(value: string): Promise<void> {
  const address = webAddress(value);
  if (!address) return;
  if (!isTauri()) { window.open(address, "_blank", "noopener,noreferrer"); return; }
  try { await invoke("open_web_page", { url: address }); }
  catch (error) { notify(translate("toastActionFailed", { error: String(error) }), { tone: "error" }); }
}

/** In the app, a click (or middle click) on any web link opens the browser. A plain browser needs nothing. */
export function startExternalLinks(): void {
  if (!isTauri()) return;
  const onClick = (event: MouseEvent) => {
    if (event.type === "auxclick" && event.button !== 1) return;
    const link = (event.target as Element | null)?.closest?.("a[href]");
    const address = link ? webAddress(link.getAttribute("href") ?? "") : null;
    if (!address) return;
    event.preventDefault();
    void openWebPage(address);
  };
  document.addEventListener("click", onClick, true);
  document.addEventListener("auxclick", onClick, true);
  import.meta.hot?.dispose(() => {
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("auxclick", onClick, true);
  });
}
