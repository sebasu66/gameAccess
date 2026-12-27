import type { ReactElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

/** The page's HTML after rendering `element` in a browser-like document: for what is drawn in a portal (AppDialog), which a static render can't show. */
export function renderToBodyHtml(element: ReactElement): string {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  flushSync(() => root.render(element));
  const html = document.body.innerHTML;
  root.unmount();
  host.remove();
  return html;
}
