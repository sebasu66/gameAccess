import PlusGate, { askForPlus } from "../components/ga/PlusGate";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ACTIVATION_CHANGED_EVENT, getActivationTier } from "../activation";
import { useNews } from "../centralDialog/useAnnouncements";
import { useAppScreen, setAppScreen } from "../appScreen";
import ActivityToasts from "../activity/ActivityToasts";
import { openArea, openSection, useGameSection } from "../gameArea";
import { translate, useI18n } from "../i18n";
import { NEW_COLLECTION_SECTION, placeSections, type NavigationPlaceId } from "./navigationTree";
import { collectionSectionId, createCollection, getCollections, openCollectionEditor } from "../collections/collections";
import { CATALOG_ON_HOME, getNavigationSelection, playCollection, newsDestination, selectNavigationSection, shellMode, useNavigationSelection } from "./navigationSelection";
import { showGameAccessCard } from "./gameAccessCard";
import { OPEN_NEWS_EVENT } from "../newDownloads";
import { PLUGIN_SECTION_EVENT } from "../pluginNav";
import { withPageTransition } from "./pageTransition";
import StatusBar from "./StatusBar";
import NavRail from "./NavRail";
import { APP_SCOPE, paletteFor, paletteVariables, playScope, usePaletteLook } from "./paletteLook";
import SceneContentTitle from "./SceneContentTitle";
import ContentHeader from "./ContentHeader";
import { applyShellLook, clearShellLook, currentCssValue, useShellLook } from "./shellLook";
import "./navigation-shell.css";
import "../templates/scene-fonts.css";
import "./scene-frame.css";
import { bigPictureActive, useBigPicture } from "../bigPicture";

/**
 * Abrir un lugar del árbol: los cuatro modos por verbo (§3d) y los dos secundarios de la botonera. Cada uno lleva a
 * la pantalla que ya existe; lo que cambió es cómo se llama y dónde se elige, no qué dibuja.
 */
function openMode(place: NavigationPlaceId) {
  const chosen = getNavigationSelection()[place];
  openExistingSection(place, chosen);
}

/** La sección por la que entra cada modo cuando todavía no se eligió una. */
const FIRST_SECTION: Record<NavigationPlaceId, string> = {
  explore: "catalog", play: "all", manage: "inventory", gameAccess: "news", settings: "general",
};

/** Ir a una sección es un cambio de página: entra animada (pageTransition.ts). */
function openExistingSection(place: NavigationPlaceId, asked: string) {
  withPageTransition(() => openSectionNow(place, asked));
}

function openSectionNow(place: NavigationPlaceId, asked: string) {
  // «+ Colección» no es un lugar donde quedarse: hace una y te deja parado en ella, con la segunda columna de la
  // barra abierta para ponerle el nombre, la distribución y elegirle juegos tocándolos (Seba, 2026-11-27).
  let section = asked;
  if (place === "play" && section === NEW_COLLECTION_SECTION) {
    // Si ya hay una recién hecha y todavía vacía, se vuelve a esa: tocar «+ Colección» dos veces no deja una ristra
    // de colecciones sin nada adentro.
    const blank = getCollections().find(item => !item.games.length && item.name === translate("colNewName"));
    const made = blank ?? createCollection(translate("colNewName"));
    openCollectionEditor(made.id);
    section = collectionSectionId(made.id);
  }
  selectNavigationSection(place, section || FIRST_SECTION[place]);
  if (place === "play") openSection("play");
  else if (place === "manage") openSection(section === "downloads" ? "downloads" : "manager");
  else if (place === "explore" && (CATALOG_ON_HOME as readonly string[]).includes(section)) setAppScreen("home");
  // Las sugerencias y los juegos nuevos los sigue dibujando la pantalla Home (HomeScreen.tsx), de parte de Explorar.
  else if (place === "explore") openSection("catalog");
  else if (place === "gameAccess") setAppScreen("home");
  // Control parental es una sección de Configuración, pero su pantalla es la del chico, no la de ajustes.
  else setAppScreen(section === "parental" ? "kids" : "settings");
}

/*
 * La botonera de mini LED de arriba a la izquierda (`FrameTools`) se fue (Seba, 2026-11-26): la barra cubre esa
 * navegación —información, soporte, cuenta y configuración son lugares suyos—, y dos menús para lo mismo sobraba.
 */

/** Something outside the plan was asked for: Game Access, with the subscription card open. */
export function openPlans() {
  openExistingSection("gameAccess", "subscription");
  showGameAccessCard("plan");
}

/** Las secciones que ya tienen a dónde ir: las de Explorar que no dibuja Home todavía son las únicas que faltan. */
const reachable = (place: NavigationPlaceId, section: string) => place !== "explore"
  || section === "catalog" || (CATALOG_ON_HOME as readonly string[]).includes(section);

/** Four zones around the existing screens while their sections move into the new hierarchy. */
export default function NavigationShell() {
  const { locale, t } = useI18n(); // In English the free plan is BASIC (its own badge).
  const screen = useAppScreen();
  const gameSection = useGameSection();
  const { unread } = useNews();
  const navigationSelection = useNavigationSelection();
  const [tier, setTier] = useState(getActivationTier);
  const mode = shellMode(screen, gameSection?.area, navigationSelection.homeMode, gameSection?.section);
  const shellRef = useRef<HTMLDivElement>(null);
  /**
   * Opening a section of the library is not one step: the Manager, for one, first puts the games screen back and only
   * then turns itself on, and in between `useGameSection` reads «Play», so the menu's selection travelled up to Jugar
   * and came back down (Seba, 2026-11-19). The section asked for wins until the app agrees, or a moment at most.
   */
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    if (!asked) return;
    if (gameSection?.section === asked) { setAsked(null); return; }
    const timer = window.setTimeout(() => setAsked(null), 900);
    return () => window.clearTimeout(timer);
  }, [asked, gameSection?.section]);
  // En Administrar la sección la manda la pantalla que está puesta; en los demás lugares, lo último elegido.
  const selectedSection = mode === "manage" ? (asked ?? (gameSection?.section === "downloads" ? "downloads" : navigationSelection.manage === "space" ? "space" : "inventory"))
    : mode === "explore" && screen !== "home" ? "catalog"
    : navigationSelection[mode];
  const look = useShellLook();
  // The style's choices that CSS cannot test by value (a pattern, an icon fill) become attributes the screen layer selects.
  const [looks, setLooks] = useState<Record<string, string>>({});
  useLayoutEffect(() => {
    applyShellLook(look);
    setLooks({ "data-rail-graphic": currentCssValue("--ga-nav-rail-graphic"), "data-icon-fill": currentCssValue("--ga-nav-icon-fill"), "data-button-fill": currentCssValue("--ga-nav-button-fill") });
  }, [look]);
  useEffect(() => () => clearShellLook(), []);
  /**
   * La paleta del ámbito en el que estamos (paletteLook.ts, Seba 2026-11-26). Cada vista de Jugar puede tener la
   * suya; lo que no tiene una propia usa la de la aplicación. Se escribe en el documento, no en el shell, porque
   * la zona de contenido vive afuera de esta capa y también tiene que tomar el color.
   */
  const palette = usePaletteLook();
  const scope = mode === "play" ? playScope(selectedSection) : APP_SCOPE;
  useLayoutEffect(() => {
    const root = document.documentElement;
    const written = paletteVariables(paletteFor(palette, scope));
    for (const [name, value] of Object.entries(written)) root.style.setProperty(name, value);
    return () => { for (const name of Object.keys(written)) root.style.removeProperty(name); };
  }, [palette, scope]);
  const bigPicture = useBigPicture();
  // The content zone is outside the shell's layer: the mode goes on the page so the zone takes its colour too (§4.3).
  // Set and removed in the same effect: with two, a remount (hot reload) could run the removal after the setting and
  // leave the content zone without its mode colour (the running stage of a download lost its fill).
  useLayoutEffect(() => {
    // Big Screen se ve siempre igual: no hereda el color ni el material de la página desde la que se entró.
    document.documentElement.dataset.gaNavMode = bigPicture ? "play" : mode;
    // Y en qué página está: cada vista de Jugar puede traer su propio material de mesa (Seba, 2026-11-28).
    document.documentElement.dataset.gaNavSection = bigPicture ? "all" : selectedSection;
    return () => { delete document.documentElement.dataset.gaNavMode; delete document.documentElement.dataset.gaNavSection; };
  }, [mode, selectedSection, bigPicture]);
  // Las tiras y su animación de apertura se fueron con ellas (Seba, 2026-11-26): el lugar se elige en la barra, que
  // está siempre a la vista, así que ya no hay una pantalla que se transforme en otra ni nada que animar entre las dos.


  // Antes de pintar: la disposición de toda la ventana depende de esta clase.
  useLayoutEffect(() => {
    document.documentElement.classList.add("ga-navigation-shell");
    const updateTier = () => setTier(getActivationTier());
    window.addEventListener(ACTIVATION_CHANGED_EVENT, updateTier);
    return () => {
      document.documentElement.classList.remove("ga-navigation-shell");
      window.removeEventListener(ACTIVATION_CHANGED_EVENT, updateTier);
    };
  }, []);

  /**
   * **Tab recorre las páginas del lugar en el que estás** (Seba, 2026-12-02): en Jugar, la grilla, los mazos, la colmena y
   * cada colección (menos «+ Colección», que crea una); en Explorar, Administrar y Game Access, su segundo nivel. Mayús + Tab
   * va para atrás. No se mete donde Tab sirve para moverse entre campos: configuración, diálogos, la barra y los campos.
   */
  const cycle = useRef({ mode, section: selectedSection, go: (_place: NavigationPlaceId, _section: string) => {} });
  cycle.current = { mode, section: selectedSection, go: (place, section) => { if (place === mode) setAsked(section); openExistingSection(place, section); } };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || event.repeat) return;
      const { mode: place, section, go } = cycle.current;
      if (place === "settings" || bigPictureActive() || document.querySelector('[role="dialog"][aria-modal="true"], .ga-detail-overlay')) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select, [role='textbox'], [role='dialog'], .ga-rail, .ga-float, .ga-pad-keyboard"))) return;
      const pages = placeSections(place).filter(item => item.id !== NEW_COLLECTION_SECTION && reachable(place, item.id)).map(item => item.id);
      if (pages.length < 2) return;
      event.preventDefault();
      event.stopPropagation();
      const at = Math.max(0, pages.indexOf(section));
      go(place, pages[(at + (event.shiftKey ? -1 : 1) + pages.length) % pages.length]);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  useEffect(() => {
    const showPlugins = () => selectNavigationSection("settings", "plugins");
    // A notice or an Activity entry opens a news item (newDownloads.ts goes to Home): new downloads are Catalog's.
    const showNews = (event: Event) => { const to = newsDestination(String((event as CustomEvent<string>).detail ?? "")); selectNavigationSection(to.mode, to.section); if (to.mode === "gameAccess") showGameAccessCard("news"); };
    window.addEventListener(PLUGIN_SECTION_EVENT, showPlugins);
    window.addEventListener(OPEN_NEWS_EVENT, showNews);
    return () => { window.removeEventListener(PLUGIN_SECTION_EVENT, showPlugins); window.removeEventListener(OPEN_NEWS_EVENT, showNews); };
  }, []);

  // La botonera del marco (components/ga/FrameModes.tsx) está apagada desde el 2026-11-27: quedó redundante con
  // esta barra de navegación. De ella se rescató Big Picture, que ahora vive al pie de la barra (NavRail.tsx). El
  // componente, su CSS y sus íconos siguen en el repositorio hasta decidir si se borran del todo. Con la botonera
  // fuera, el hueco del centro de la barra de estado se cierra solo: su ancho lo mide el marco, y sin ella da cero.
  return <div className="ga-nav-shell" ref={shellRef} data-mode={mode} {...looks}>
    {/* La barra: el árbol entero, niveles 1 y 2 siempre a la vista, y el 3 colgando de la sección elegida. */}
    <NavRail place={mode} section={selectedSection} reachable={reachable}
      onSection={(chosen, section) => { if (chosen === mode) setAsked(section); openExistingSection(chosen, section); }}
      onLocked={askForPlus} />
    <PlusGate onSeePlans={openPlans} />
    {/* The plan, always in sight: at the first column's top right, or at the content's when that column is folded away. */}
    {/* La chapa del plan se mudó a la barra de estado (StatusBar.tsx, Seba 2026-11-27): acá arriba era lo único que
        quedaba en una franja que igual se comía el alto de un encabezado entero. */}
    <ContentHeader section={selectedSection} />
    {/* En una colección no va: la columna de la izquierda ya dice cuál es, y la página es del jugador —no se la
        invade con interfaz genérica— (Seba, 2026-11-27). */}
    {mode === "play" && playCollection(navigationSelection) ? null : <SceneContentTitle mode={mode} section={selectedSection} onLocked={askForPlus} />}
    {/* La columna de la derecha se fue (Seba, 2026-11-27): reservar todo ese ancho para avisos era demasiado. Lo
        que pasa se cuenta arriba a la derecha, como toast apilables que se van solos, y el historial completo sigue
        en Game Access. */}
    <ActivityToasts />
    <StatusBar />
  </div>;
}
