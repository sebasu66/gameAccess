import { setAppScreen } from "./appScreen";
import { selectNavigationSection } from "./navigation/navigationSelection";

/** The taste profile's own page (Explorar › Perfil de gustos): where the notice of an updated profile leads. */
export function openTasteProfile(): void {
  selectNavigationSection("explore", "tasteProfile");
  setAppScreen("home");
}
