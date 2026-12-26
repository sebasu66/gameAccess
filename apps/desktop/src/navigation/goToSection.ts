/** Going to a section of the tree, as the navigation bar does it (NavigationShell and the player's AI share it). */
import { setAppScreen } from "../appScreen";
import { openSection } from "../gameArea";
import type { NavigationPlaceId } from "./navigationTree";
import { CATALOG_ON_HOME, selectNavigationSection, selectNavigationTab } from "./navigationSelection";
import { withPageTransition } from "./pageTransition";

/** La sección por la que entra cada modo cuando todavía no se eligió una. */
const FIRST_SECTION: Record<NavigationPlaceId, string> = {
  explore: "catalog", play: "all", manage: "inventory", gameAccess: "news", settings: "general",
};

/** Ir a una sección es un cambio de página: entra animada (pageTransition.ts). */
export function goToSection(place: NavigationPlaceId, asked: string) {
  withPageTransition(() => openSectionNow(place, asked));
}

/** Va a una pestaña de Configuración (por ejemplo General › Control por IA), con la misma transición que la botonera. */
export function goToSettingsTab(section: string, tab: string) {
  withPageTransition(() => { openSectionNow("settings", section); selectNavigationTab("settings", section, tab); });
}

function openSectionNow(place: NavigationPlaceId, asked: string) {
  // «+ Colección» es la página para armar una nueva (collections/CollectionCreate.tsx): no crea nada hasta el final.
  const section = asked;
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
