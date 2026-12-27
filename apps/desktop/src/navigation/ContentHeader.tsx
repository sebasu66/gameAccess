/**
 * The content header (vault/Rediseño de navegación.md §4.3), one piece for every section: in the gap right of the
 * title's chevrons, a search over what is on screen or a summary of two or three facts. The game sections have none:
 * their banner goes up level with the title and the game search sits with the filters (DownloadCatalogPanel).
 */
import { GaSearchField } from "../components/ga/SearchField";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { filterBlocks, headerKind } from "./headerSlot";

/** A search over the blocks of the screen on show (settings groups, help topics): it filters while typing. A screen
 *  whose blocks are only one part of it puts it there (Game Access › Support, over its questions). */
export function PageSearch({ section }: { section: string }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => setQuery(""), [section]);
  useEffect(() => {
    const screens = () => [...document.querySelectorAll<HTMLElement>(".ga-screen, [data-ga-search-root]")].filter(screen => screen.offsetParent || getComputedStyle(screen).position === "fixed");
    const apply = () => { let count = 0; for (const screen of screens()) count += filterBlocks(screen, query); setShown(query.trim() ? count : null); };
    apply();
    // A new tab or a block that loads later is filtered too.
    const observer = new MutationObserver(() => { observer.disconnect(); apply(); for (const screen of screens()) observer.observe(screen, { childList: true, subtree: true }); });
    for (const screen of screens()) observer.observe(screen, { childList: true, subtree: true });
    return () => { observer.disconnect(); for (const screen of screens()) filterBlocks(screen, ""); };
  }, [query, section]);
  return <div className="ga-nav-head-search">
    <GaSearchField data-ga-head-search="" type="text" value={query} onChange={setQuery} hint={t("navSearchPage")} clearLabel={t("uiLimpiarBusqueda")} onClear={query ? () => setQuery("") : undefined}
      onKeyDown={event => { if (event.key === "Escape" && query) { event.stopPropagation(); setQuery(""); } }} />
    {shown === 0 ? <p className="ga-nav-head-note" role="status">{t("navSearchNone", { q: query.trim() })}</p> : null}
  </div>;
}

export default function ContentHeader({ section }: { section: string }) {
  const { t } = useI18n();
  const kind = headerKind(section);
  // The content zone starts higher where there is no header (navigation-shell.css reads this).
  // No se borra al desmontar: en desarrollo React monta dos veces y la limpieza del primero borraba la marca del
  // segundo, y sin marca el contenido vuelve a dejar libre el alto de un encabezado que no existe.
  useEffect(() => { document.documentElement.dataset.gaNavHead = kind; }, [kind]);
  if (kind === "games" || kind === "none") return null;
  return <header className="ga-nav-head" aria-label={t("navHeadAria")}>
    <div className="ga-nav-head-main"><PageSearch section={section} /></div>
  </header>;
}
