import accionCover from "./assets/smart-covers/accion.png";
import aventuraCover from "./assets/smart-covers/aventura.png";
import carrerasCover from "./assets/smart-covers/carreras.png";
import estrategiaCover from "./assets/smart-covers/estrategia.png";
import rpgCover from "./assets/smart-covers/rpg.png";
import terrorCover from "./assets/smart-covers/terror.png";

/**
 * Example games for the empty screens (Búsqueda smart and Sugerencias IA): one per genre, all made up
 * (assets/smart-covers, made with ComfyUI). Each one is marked "Ejemplo" on its cover.
 */
export const SAMPLE_GAMES: Array<{ cover: string; name: string }> = [
  { cover: accionCover, name: "NEON VORTEX" },
  { cover: aventuraCover, name: "The Lost Atlas" },
  { cover: carrerasCover, name: "REDLINE CIRCUIT" },
  { cover: estrategiaCover, name: "IRON FRONTIER" },
  { cover: rpgCover, name: "Emberfall" },
  { cover: terrorCover, name: "Hollow Chapel" },
];
