/**
 * The style of a web component, put into its shadow root without a <style> element.
 *
 * In the installed app a `<style>` written into a shadow root is blocked: Tauri adds a nonce to the page's
 * `style-src` (the page itself has a <style>), and with a nonce in the list the browser ignores 'unsafe-inline'.
 * Without its rules every shape of the piece is drawn in the default black (the hive showed black hexagons).
 * A constructable stylesheet is not an element and the policy does not apply to it, so it works in both.
 * One sheet per CSS text is shared by every instance of the component.
 */
const sheets = new Map<string, CSSStyleSheet>();

export function adoptStyles(root: ShadowRoot, css: string): void {
  if (typeof CSSStyleSheet === "undefined" || !("adoptedStyleSheets" in root)) {
    // A browser without constructable stylesheets: the element is the only way left.
    if (!root.querySelector("style[data-ga-adopted]")) {
      const style = document.createElement("style");
      style.dataset.gaAdopted = "";
      style.textContent = css;
      root.prepend(style);
    }
    return;
  }
  let sheet = sheets.get(css);
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    sheets.set(css, sheet);
  }
  if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}

/**
 * What a web component extends. Outside a browser (the unit tests render screens on the server, with no DOM) there is no
 * HTMLElement and `extends HTMLElement` would stop the whole module from loading; an empty class stands in there, and the
 * element is never created (the `customElements.define` of each component is guarded the same way).
 */
export const ElementBase = (typeof HTMLElement === "undefined" ? class {} : HTMLElement) as typeof HTMLElement;
