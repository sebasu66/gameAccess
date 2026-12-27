import { useLayoutEffect, useRef } from "react";
import GaBreadcrumb from "../components/ga/Breadcrumb";
import { useInkOver } from "./inkOver";
import { editSlotRef } from "../components/ga/EditToggle";
import { crumbNoteSlotRef } from "../components/ga/CrumbNote";
import { useI18n, type TranslationKey } from "../i18n";
import { NAVIGATION, SECONDARY, placeSections, type NavigationPlaceId } from "./navigationTree";
import { useCollections } from "../collections/collections";

/** Los dos árboles juntos: el título del contenido nombra igual un modo con tira y uno de los secundarios. */
const PLACES = [...NAVIGATION, ...SECONDARY] as readonly {
  id: NavigationPlaceId; label: TranslationKey;
  sections: readonly { id: string; label: TranslationKey }[];
}[];

/** The real section and its existing tabs, above the original screen content. */
/** `onLocked` stays in the shape for the shell, though the title itself no longer opens the plans (§4.53). */
export default function SceneContentTitle({ mode, section }: { mode: NavigationPlaceId; section: string; onLocked: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  // Texto blanco o negro según el fondo que tenga detrás esta pantalla, vuelto a decidir cuando cambia (inkOver.ts).
  const ink = useInkOver(headRef, `${mode}:${section}`);
  const current = PLACES.find(item => item.id === mode)!;
  // Con las colecciones del jugador, que son secciones de Jugar aunque no estén escritas en el árbol.
  const sections = placeSections(mode, useCollections());
  const chosen = sections.find(item => item.id === section) ?? sections[0];
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const root = document.documentElement;
      root.style.setProperty("--ga-scene-content-top", `${Math.ceil(el.getBoundingClientRect().bottom)}px`);
      // Cuánto lugar ocupa el encabezado a la izquierda: la barra de la grilla empieza después, porque los dos
      // comparten renglón desde que el título se hizo chico (Seba, 2026-11-27/28).
      const head = el.querySelector(".ga-scene-content-head");
      root.style.setProperty("--ga-scene-title-w", head ? `${Math.ceil(head.getBoundingClientRect().width)}px` : "0px");
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    const row = el.querySelector(".ga-scene-content-head");
    if (row) observer.observe(row);
    update();
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--ga-scene-content-top");
      document.documentElement.style.removeProperty("--ga-scene-title-w");
    };
  }, [mode, section]);
  // Dónde estás, en el camino de siempre (components/ga/Breadcrumb.tsx): el mismo de la ficha del juego, para
  // que la aplicación tenga un solo formato (Seba, 2026-11-28).
  // Y al costado, el lugar fijo del lápiz de editar (components/ga/EditToggle.tsx): el mismo en todas las pantallas.
  return <div className="ga-scene-content-title" ref={ref}>
    <div className="ga-scene-content-head" ref={headRef} data-ink={ink} data-over-art={mode === "gameAccess" || undefined}>
      {/* En Game Access el camino es solo el nombre de la pantalla, pero el lugar está reservado igual que en las demás. */}
      <GaBreadcrumb className="ga-scene-content-heading" label={t("detailSheetPath")}
        trail={mode === "gameAccess" ? [] : [t(current.label)]} current={mode === "gameAccess" ? t(current.label) : chosen.text ?? t(chosen.label)} />
      {/* La nota de la pantalla (CrumbNote.tsx): qué es lo que se ve, en la misma fila y con la misma letra. */}
      <div className="ga-crumb-note-slot" ref={crumbNoteSlotRef} />
      <div className="ga-edit-slot" ref={editSlotRef} />
    </div>
    {/* The third level is not here: it hangs off the item of the navigation menu (§4.53, SubmodeLens.tsx). */}
  </div>;
}
