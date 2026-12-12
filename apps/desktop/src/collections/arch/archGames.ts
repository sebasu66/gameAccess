/**
 * Las figuras de la vista de miniaturas: los juegos que tienen la suya, y las genéricas para el resto. `focus` es el
 * punto de interés de su imagen apaisada de Steam (0 = izquierda, 1 = derecha); `color`, el de su franja en el sabor.
 */
import type { CatalogGame } from "../../types";
import { gameKey, type FigureSetup } from "../collections";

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
/** Las figuras que se ven a la vez: con más no entran (Seba, 2026-12-10). */
export const ARCH_PAGE = 6;
/** Los colores de bandera que tiene el sabor. */
const COLORS = 11;
/** Una figura de las que vienen con la aplicación se guarda como `mini:nombre`. */
const BUNDLED = "mini:";
export const ARCH_FIGURES = Object.entries(files).map(([path, url]) => {
  const name = path.slice(path.indexOf("mini-") + 5, -5);
  return { id: `${BUNDLED}${name}`, name, url };
});

export interface ArchPiece {
  game: CatalogGame; figure: string; short: string; focus: number; color: number; mirror: boolean; near: boolean; flag: "left" | "right";
  /** Lo que le cambió el jugador: cuánto se corre, su tamaño y una imagen propia (que reemplaza a `figure`). */
  shift: number; size: number; own?: string;
}

/**
 * Las figuras de una página, de izquierda a derecha en el orden de la colección (así el jugador las acomoda), adelante
 * y atrás intercaladas; todas miran hacia el centro.
 */
export function archPieces(games: readonly CatalogGame[], setups: Record<string, FigureSetup> = {}): ArchPiece[] {
  const half = Math.ceil(games.length / 2);
  return games.map((game, index) => {
    const setup = setups[String(gameKey(game))] ?? {};
    const known = KNOWN[game.app_id ?? 0];
    const usual = known?.mini ?? `generica-${(index % GENERIC) + 1}`;
    const chosen = setup.art?.startsWith(BUNDLED) ? setup.art.slice(BUNDLED.length) : undefined;
    const mini = chosen && figure(chosen) ? chosen : usual;
    const looksLeft = Object.values(KNOWN).some(each => each.mini === mini && each.left);
    const own = setup.art && !setup.art.startsWith(BUNDLED) ? setup.art : undefined;
    const right = index >= half;
    return {
      game, figure: figure(mini), own,
      short: known?.short ?? (game.name.split(/:| [-–—] /)[0].trim() || game.name),
      focus: known?.focus ?? .5,
      color: known?.color ?? (index % COLORS) + 1,
      shift: setup.shift ?? 0, size: setup.size ?? 1,
      near: setup.row ? setup.row === "front" : (index % half) % 2 === 0,
      // Todas miran al centro (se espeja la que mira para el otro lado) y su bandera sale hacia afuera, a su espalda.
      mirror: !own && right !== looksLeft, flag: right ? "right" as const : "left" as const,
    };
  });
}
