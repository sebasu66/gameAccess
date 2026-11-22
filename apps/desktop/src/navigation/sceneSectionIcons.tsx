import GaIcon from "../components/ga/GaIcon";
import type { GaIconName } from "../components/ga/iconNames";

/**
 * The drawing of each section of the tree, from Game Access's own set (`src/assets/icons`, Seba 2026-11-19). It used
 * to be a hand-drawn SVG per section, copied from the prototype; the app is moving to one set so that every screen
 * shows the same kind of icon.
 */
export const SCENE_SECTION_ICON_NAMES: Record<string, GaIconName> = {
  explore: "buscar",
  smartSearch: "varita-magica",
  aiSuggestions: "bombilla",
  newGames: "estrella",
  tasteProfile: "corazon",
  play: "reproducir",
  downloads: "descargar",
  manager: "lista",
  news: "megafono",
  support: "ayuda",
  subscription: "corona",
  general: "ajustes",
  appearance: "paleta",
  plugins: "plugin",
  parental: "nino",
};

export const SCENE_SECTION_ICONS: Record<string, React.ReactNode> = Object.fromEntries(
  Object.entries(SCENE_SECTION_ICON_NAMES).map(([section, name]) => [section, <GaIcon key={section} name={name} />]),
);
