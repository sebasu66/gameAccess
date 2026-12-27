import GaIcon from "../components/ga/GaIcon";
import type { GaIconName } from "../components/ga/iconNames";

/**
 * The drawing of each section of the tree, from Game Access's own set (`src/assets/icons`, Seba 2026-11-19). It used
 * to be a hand-drawn SVG per section, copied from the prototype; the app is moving to one set so that every screen
 * shows the same kind of icon.
 */
export const SCENE_SECTION_ICON_NAMES: Record<string, GaIconName> = {
  // Los lugares del árbol (nivel 1). Los de Explorar, Jugar y Administrar son los que ya eligió Seba para las teclas
  // del marco (vault/Navegación por tiras.md §3d): el mapa plegado, el play y la llave inglesa.
  play: "reproducir",
  // No hay binoculares en el set (Seba los pidió, 2026-11-26): la brújula es lo más cerca que hay de «descubrir».
  explore: "brujula",
  // La librería: tres lomos de libro parados, que es la forma de tres columnas.
  manage: "libros",
  gameAccess: "informacion",
  settings: "configuracion",
  parental: "nino",
  // Las secciones (nivel 2). Regla de §3d: el dibujo de un lugar no puede ser el de una de sus secciones.
  catalog: "tienda",
  smartSearch: "varita-magica",
  aiSuggestions: "bombilla",
  newGames: "estrella",
  tasteProfile: "corazon",
  all: "cuadricula",
  views: "capas",
  collections: "carpeta-favoritos-1",
  inventory: "lista",
  downloads: "descargar",
  space: "disco",
  kidsGames: "mando",
  kidsTime: "reloj",
  kidsFilter: "filtro",
  news: "megafono",
  support: "ayuda",
  subscription: "corona",
  general: "ajustes",
  appearance: "paleta",
  plugins: "plugin",
  // Lo que queda del árbol anterior y todavía nombra alguna pantalla.
  manager: "lista",
};

export const SCENE_SECTION_ICONS: Record<string, React.ReactNode> = Object.fromEntries(
  Object.entries(SCENE_SECTION_ICON_NAMES).map(([section, name]) => [section, <GaIcon key={section} name={name} />]),
);
