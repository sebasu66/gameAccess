/**
 * Qué muestra el encabezado del contenido (§4.3): nada en las secciones de juegos (su búsqueda va con los filtros,
 * DownloadCatalogPanel) y una búsqueda sobre lo que hay en pantalla donde sirve.
 *
 * **El resumen de dos o tres datos se fue** (Seba, 2026-11-27): «Sin leer 0» no le decía nada a nadie y se comía
 * una franja del alto de un encabezado arriba de todo. Lo que importa de esos números está en su propia pantalla.
 */
export const GAME_SEARCH_SECTIONS: readonly string[] = ["catalog", "newGames", "all", "inventory"];
/** Soporte lleva su búsqueda dentro de las preguntas frecuentes (HomeScreen.tsx): arriba tapaba la página. */
export const PAGE_SEARCH_SECTIONS: readonly string[] = [];
export const SETTINGS_SECTIONS: readonly string[] = ["general", "appearance", "plugins", "parental"];
export type HeaderKind = "games" | "page" | "none";
export const headerKind = (section: string): HeaderKind =>
  GAME_SEARCH_SECTIONS.includes(section) ? "games" : PAGE_SEARCH_SECTIONS.includes(section) ? "page" : "none";

/** Blocks a search over the screen can hide: settings groups and fields, help topics. */
export const PAGE_SEARCH_BLOCKS = ".ga-settings-group, fieldset, .ga-rail-field, .ga-help-topic";

/** Accent- and case-free text, the way the game search compares names. */
export const plainText = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Shows only the blocks under `root` whose text has every word of `query`; returns how many stayed. */
export function filterBlocks(root: ParentNode, query: string, hiddenClass = "ga-nav-filtered"): number {
  const words = plainText(query.trim()).split(/\s+/).filter(Boolean);
  let shown = 0;
  root.querySelectorAll<HTMLElement>(PAGE_SEARCH_BLOCKS).forEach(block => {
    const text = plainText(block.textContent ?? "");
    const match = words.every(word => text.includes(word));
    block.classList.toggle(hiddenClass, !match);
    if (match && words.length && block instanceof HTMLDetailsElement) block.open = true;
    if (match) shown += 1;
  });
  return shown;
}
