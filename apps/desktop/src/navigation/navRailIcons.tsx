import { Heart,
  Baby, Binoculars, Crown, Download, Folder, HardDrive, Hexagon, Info, Layers, LayoutGrid, Library, List,
  Megaphone, Palette, Play, Plug, Plus, Settings, SlidersHorizontal, Sparkles, Star, Store, Wand2,
} from "lucide-react";
import type { ReactNode } from "react";

/**
 * Los dibujos de la barra de navegación (Seba, 2026-11-26): **los del diseño que me pasó**, que son de línea, no
 * los del set propio de la aplicación. El set propio es de relleno y a este tamaño, en una tira de cuadritos, se
 * emparejaba todo; estos son de trazo y se leen uno por uno.
 *
 * El resto de la aplicación sigue con el set propio (`sceneSectionIcons.tsx`): acá es solo la barra.
 */
export const NAV_RAIL_ICONS: Record<string, ReactNode> = {
  // Los lugares
  play: <Play fill="currentColor" />,
  explore: <Binoculars />,
  manage: <Library />,
  // El logo de Game Access (el redondo del rincón de la portada) en lugar de un dibujo de línea.
  gameAccess: <img className="ga-rail-logo" src="/brand/app-icon.png" alt="" draggable={false} />,
  settings: <Settings />,
  // Jugar
  all: <LayoutGrid />,
  decks: <Layers />,
  hive: <Hexagon />,
  // «+ Colección» es la página donde se crea una; cada colección creada lleva la carpeta.
  collections: <Plus />,
  collection: <Folder />,
  // Explorar
  catalog: <Store />,
  smartSearch: <Wand2 />,
  aiSuggestions: <Sparkles />,
  tasteProfile: <Heart />,
  newGames: <Star />,
  // Administrar
  inventory: <List />,
  downloads: <Download />,
  space: <HardDrive />,
  // Información
  news: <Megaphone />,
  support: <Info />,
  subscription: <Crown />,
  // Configuración
  general: <SlidersHorizontal />,
  appearance: <Palette />,
  parental: <Baby />,
  plugins: <Plug />,
};

/** El dibujo de una sección, con el de las colecciones del jugador, que no están escritas en el árbol. */
export const navRailIcon = (section: string): ReactNode =>
  NAV_RAIL_ICONS[section] ?? (section.startsWith("col:") ? NAV_RAIL_ICONS.collection : undefined);
