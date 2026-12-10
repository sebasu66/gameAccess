/**
 * Las figuras de la vista de miniaturas: los juegos que tienen la suya, y las genéricas para el resto. `focus` es el
 * punto de interés de su imagen apaisada de Steam (0 = izquierda, 1 = derecha); `color`, el de su franja en el sabor.
 */
import type { CatalogGame } from "../../types";

const files = import.meta.glob("../../assets/arco/mini-*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const figure = (name: string) => files[`../../assets/arco/mini-${name}.webp`];

interface Known { mini: string; short: string; focus: number; color: number; /** Ya mira a la izquierda. */ left?: boolean }
const KNOWN: Record<number, Known> = {
  1245620: { mini: "elden", short: "Elden Ring", focus: .5, color: 1, left: true },
  1086940: { mini: "bg3", short: "Baldur's Gate 3", focus: .27, color: 2 },
  292030: { mini: "witcher", short: "The Witcher 3", focus: .66, color: 3 },
  489830: { mini: "skyrim", short: "Skyrim", focus: .74, color: 4 },
  374320: { mini: "souls", short: "Dark Souls III", focus: .64, color: 5, left: true },
  435150: { mini: "divinity", short: "Divinity 2", focus: .7, color: 6, left: true },
  1096530: { mini: "solasta", short: "Solasta", focus: .55, color: 7 },
  1903340: { mini: "clair", short: "Clair Obscur", focus: .58, color: 8 },
  2054970: { mini: "dogma", short: "Dragon's Dogma 2", focus: .48, color: 9 },
  1771300: { mini: "kcd", short: "Kingdom Come II", focus: .65, color: 10 },
  1184370: { mini: "pathfinder", short: "Pathfinder", focus: .68, color: 11 },
};
const GENERIC = 4;
export const ARCH_PAGE = 11;

export interface ArchPiece { game: CatalogGame; figure: string; short: string; focus: number; color: number; mirror: boolean; near: boolean; flag: "left" | "right" }

/**
 * Las figuras de una página, en su orden de izquierda a derecha: los nombres largos van atrás (donde la franja es más
 * larga) y los cortos adelante, intercalados; todas miran hacia el centro.
 */
export function archPieces(games: readonly CatalogGame[]): ArchPiece[] {
  const found = games.map((game, index) => {
    const known = KNOWN[game.app_id ?? 0];
    return {
      game, known,
      figure: figure(known?.mini ?? `generica-${(index % GENERIC) + 1}`),
      short: known?.short ?? (game.name.split(/:| [-–—] /)[0].trim() || game.name),
      focus: known?.focus ?? .5,
      color: known?.color ?? (index % ARCH_PAGE) + 1,
    };
  });
  const longest = new Set([...found].sort((a, b) => b.short.length - a.short.length).slice(0, Math.ceil(found.length / 2)));
  const rear = found.filter(piece => longest.has(piece)), fore = found.filter(piece => !longest.has(piece));
  // Los dos grupos se paran igual: adelante, atrás, adelante…
  const half = Math.ceil(found.length / 2);
  return found.map((_, index) => {
    const { known, ...piece } = (index % 2 ? fore : rear)[Math.floor(index / 2)];
    const right = index >= half;
    // Todas miran al centro (se espeja la que mira para el otro lado) y su bandera sale hacia afuera, a su espalda.
    return { ...piece, near: (index % half) % 2 === 0, mirror: right !== Boolean(known?.left), flag: right ? "right" as const : "left" as const };
  });
}
