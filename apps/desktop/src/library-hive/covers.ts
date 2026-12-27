import { useEffect, useState } from "react";
import { gameCardKey, useGameCards } from "../gameCard";
import type { HiveArt } from "./hive";
import { frameAspect, useOwnPictures } from "../gameImages";
import { gridArt, useGridState } from "../steamGridArt";
import type { CatalogGame } from "../types";

/**
 * Qué imagen de cada juego usa la colmena (vault/Colmena.md).
 *
 * Steam publica varias, y para un hexágono importa cuál, porque lo que no cubre la imagen hay que rellenarlo.
 * Medidas sobre el CDN (Seba preguntó, 2026-11-22):
 *
 * | archivo | tamaño | proporción |
 * |---|---|---|
 * | `capsule_231x87` | 231 × 87 | 2,66 |
 * | `library_hero` | 1920 × 620 | 3,10 |
 * | `header` | 460 × 215 | 2,14 |
 * | `capsule_616x353` | 616 × 353 | 1,75 |
 * | **`hero_capsule`** | **374 × 448** | **0,83** |
 * | `library_600x900` | 600 × 900 | 0,67 |
 *
 * La de arriba de todo es la más parecida a un cuadrado: `hero_capsule`, la que la tienda usa en su ficha. Como el
 * hexágono es apenas más ancho que alto, con ella el hueco que queda es mucho menor que con el `header`, y además
 * trae el arte principal del juego en vez de una franja.
 *
 * No viene en los datos del catálogo: se arma por convención desde el app id, así que puede no existir. Por eso se
 * prueba antes de usarla y, si no está, se cae a las que sí vienen en la ficha.
 *
 * Y por encima de todo eso está **la imagen que el jugador le puso al juego** (`gameCard.ts`): la del hexágono si la
 * hay y, si no, su portada. Con eso puede arreglar por su cuenta cualquier juego que no tenga buen arte (Seba,
 * 2026-11-22).
 *
 * En el medio, si el jugador puso su clave de [[SteamGridDB]] (`steamGridArt.ts`), el arte **cuadrado** de ahí, que
 * es el que mejor le va a un hexágono. Sin clave, ese escalón no existe y todo sigue igual.
 *
 * El orden queda: **la del jugador → SteamGridDB → `hero_capsule` → la del catálogo**.
 */
const heroCapsule = (appId: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/hero_capsule.jpg`;

/** El logo con fondo transparente, el de la ficha de la biblioteca de Steam. Armado por convención: se prueba antes. */
const logoOf = (appId: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/logo.png`;
const logos = new Map<number, string>();
/**
 * Where the logo really is inside its picture and how light it is (0 black, 255 white), measured against nothing but its own opaque pixels. Steam keeps each logo in the corner or the foot of a wide transparent
 * canvas (Phasmophobia's sits at the bottom), so drawing the whole picture centred leaves the logo low; the part with pixels is measured
 * and centred instead, and a dark logo is told apart so the hexagon can put light behind it. Without that (a server that does not allow
 * reading the picture) the logo is drawn as it comes.
 */
export interface LogoShape { x: number; y: number; w: number; h: number; width: number; height: number; lum: number }
const shapes = new Map<number, LogoShape>();
function measureLogo(appId: number, url: string, done: () => void) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.onload = () => {
    try {
      const { naturalWidth: width, naturalHeight: height } = image;
      if (!width || !height) return;
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, width, height).data;
      let left = width, top = height, right = -1, bottom = -1, light = 0, count = 0;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 4;
        if (pixels[at + 3] < 24) continue;
        if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
        // Weighted by how opaque each pixel is: the soft edge of a light logo carries dark colour that would say it is dark.
        const weight = pixels[at + 3] / 255;
        light += (pixels[at] * .3 + pixels[at + 1] * .6 + pixels[at + 2] * .1) * weight; count += weight;
      }
      if (!count) return;
      shapes.set(appId, { x: left / width, y: top / height, w: (right - left + 1) / width, h: (bottom - top + 1) / height, width, height, lum: light / count });
      done();
    } catch { /* the picture cannot be read: the logo stays as it comes */ }
  };
  image.src = url;
}
const triedLogo = new Set<number>();

/** La que trae la ficha, de la más cuadrada a la más apaisada. */
export const catalogCover = (game: CatalogGame) => game.header_image || game.capsule_image || game.hero_image || "";

const known = new Map<number, string>();
const tried = new Set<number>();

/** Lo que trajo SteamGridDB, por app id. Vacío mientras no haya clave. */
const fromGrid = new Map<number, string>();
const askedGrid = new Set<number>();

/**
 * La mejor imagen de cada juego; las que hay que probar van apareciendo a medida que se confirman. `aspect` dice cómo
 * entra en su caja: la que el jugador puso **para el hexágono** la llena según su encuadre; las demás van enteras.
 *
 * Con la colmena en modo logo, el logo de Steam va en lugar de la carátula (`isLogo` dice cuáles lo tienen): la imagen
 * que el jugador puso para el hexágono sigue mandando.
 */
export function useCovers(games: readonly CatalogGame[], mode: HiveArt = "cover", perGame: Readonly<Record<string, HiveArt>> = {}): ((game: CatalogGame) => string) & { aspect: (game: CatalogGame) => string; isLogo: (game: CatalogGame) => boolean; shape: (game: CatalogGame) => LogoShape | undefined } {
  const [, bump] = useState(0);
  const modeOf = (game: CatalogGame): HiveArt => perGame[gameCardKey(game)] ?? mode;
  const wantsLogo = games.map(game => (modeOf(game) === "logo" ? game.app_id ?? 0 : 0)).join("|");
  // Si el jugador cambia la imagen de un juego, la vista se entera.
  const cards = useGameCards();
  const sourceOf = (game: CatalogGame) => cards[gameCardKey(game)]?.hex ?? cards[gameCardKey(game)]?.cover;
  const own = useOwnPictures(games.map(sourceOf));
  const ownOf = (game: CatalogGame) => own.get(sourceOf(game) ?? "") || undefined;
  const grid = useGridState();
  const ids = games.map(game => game.app_id ?? game.id).join("|");
  useEffect(() => {
    let alive = true;
    const pending = new Set<number>();
    for (const game of games) {
      const appId = game.app_id;
      if (!appId || tried.has(appId)) continue;
      tried.add(appId);
      pending.add(appId);
      const url = heroCapsule(appId);
      const image = new Image();
      image.onload = () => { pending.delete(appId); known.set(appId, url); if (alive) bump(turn => turn + 1); };
      image.onerror = () => { pending.delete(appId); };
      image.src = url;
    }
    // One still loading when the view changes is asked again, so it is not left without its picture.
    return () => { alive = false; for (const appId of pending) tried.delete(appId); };
  }, [ids]);
  // Los logos se prueban solo cuando la colmena los muestra.
  useEffect(() => {
    let alive = true;
    const pending = new Set<number>();
    for (const game of games) {
      const appId = game.app_id;
      if (modeOf(game) !== "logo" || !appId || triedLogo.has(appId)) continue;
      triedLogo.add(appId);
      pending.add(appId);
      const url = logoOf(appId);
      const image = new Image();
      image.onload = () => { pending.delete(appId); logos.set(appId, url); if (alive) bump(turn => turn + 1); measureLogo(appId, url, () => { if (alive) bump(turn => turn + 1); }); };
      image.onerror = () => { pending.delete(appId); };
      image.src = url;
    }
    return () => { alive = false; for (const appId of pending) triedLogo.delete(appId); };
  }, [ids, wantsLogo]);
  // Con clave puesta, se le pregunta a SteamGridDB por los juegos que están a la vista. Rust se acuerda de lo que
  // ya preguntó, así que entrar y salir de la vista no vuelve a pedir nada.
  useEffect(() => {
    if (!grid.connected) return;
    let alive = true;
    for (const game of games) {
      const appId = game.app_id;
      if (!appId || askedGrid.has(appId)) continue;
      askedGrid.add(appId);
      void gridArt(appId).then(url => {
        if (!url || !alive) return;
        fromGrid.set(appId, url);
        bump(turn => turn + 1);
      });
    }
    return () => { alive = false; };
  }, [ids, grid.connected]);
  const ownHex = (game: CatalogGame) => cards[gameCardKey(game)]?.hex ? ownOf(game) : undefined;
  const logo = (game: CatalogGame) => modeOf(game) === "logo" && !ownHex(game) && game.app_id ? logos.get(game.app_id) : undefined;
  // La del jugador si la hay y se puede leer (gameImages.tsx); si no, lo de siempre. En modo logo, el logo va antes que
  // todo menos que la imagen puesta para el hexágono.
  return Object.assign((game: CatalogGame) => logo(game)
    || ownOf(game)
    || (game.app_id ? fromGrid.get(game.app_id) : undefined)
    || (game.app_id ? known.get(game.app_id) : undefined)
    || catalogCover(game), {
    aspect: (game: CatalogGame) => {
      if (logo(game)) return "xMidYMid meet";
      return ownHex(game) ? frameAspect(cards[gameCardKey(game)]?.frame?.hex) : "xMidYMin meet";
    },
    isLogo: (game: CatalogGame) => Boolean(logo(game)),
    shape: (game: CatalogGame) => (logo(game) && game.app_id ? shapes.get(game.app_id) : undefined),
  });
}
