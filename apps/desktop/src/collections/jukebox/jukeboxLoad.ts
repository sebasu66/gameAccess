import { useEffect } from "react";
import type { CatalogGame } from "../../types";
import { findFocus, type Picture } from "./jukeboxFraming";
import { motionLog } from "../../motion/motionDebug";

/**
 * La carga de imágenes de la rocola. Nada de esto traba el dial: todo llega por detrás y lo que todavía no llegó se
 * corta al pasar a otra cosa (Seba, 2026-12-10). Los fondos de todos los juegos de la colección se piden de antemano;
 * las miniaturas y el video, recién cuando el dial se queda en un juego.
 */

/** Las imágenes de fondo posibles de un juego, la mejor primero. */
export const backdropsOf = (game: CatalogGame) => [
  game.app_id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/library_hero.jpg` : undefined,
  game.hero_image ?? undefined, game.header_image ?? undefined,
].filter((source): source is string => Boolean(source));

/** Las de Steam se pueden leer (para encuadrarlas): pidiéndolas siempre así, se descargan una sola vez. */
export const corsOf = (url: string) => url.includes("steamstatic.com") ? "anonymous" as const : undefined;

/** Pide una imagen. Si la señal se aborta antes de que llegue, la descarga se corta. */
export function loadImage(url: string, signal: AbortSignal): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    if (signal.aborted) { resolve(null); return; }
    const image = new Image();
    const end = (found: HTMLImageElement | null) => {
      signal.removeEventListener("abort", stop);
      image.onload = image.onerror = null;
      resolve(found);
    };
    const stop = () => { end(null); image.src = ""; };
    signal.addEventListener("abort", stop, { once: true });
    image.onload = () => end(image);
    image.onerror = () => end(null);
    const cors = corsOf(url);
    if (cors) image.crossOrigin = cors;
    image.src = url;
  });
}

/** Los fondos que ya llegaron, con su forma y dónde tienen el motivo: se muestran sin esperar. */
export const pictures = new Map<string, Picture>();
// Keep loaded collection backgrounds reachable during this session, not only their framing metadata.
const retainedBackdrops = new Map<string, HTMLImageElement>();

export async function describe(image: HTMLImageElement, url: string): Promise<Picture> {
  retainedBackdrops.set(url, image);
  const known = pictures.get(url);
  if (known) return known;
  const picture = { ratio: image.naturalWidth / image.naturalHeight || 16 / 9, focus: await findFocus(url) };
  pictures.set(url, picture);
  return picture;
}

/** Cuántos fondos se piden a la vez: pocos, para no quitarle lugar al que se está mirando. */
const AT_ONCE = 2;

/** Pide de antemano el fondo de cada juego, en el orden en que vienen. Al salir (o cambiar el orden), se corta. */
export function usePreloadBackdrops(games: readonly CatalogGame[]) {
  const order = games.map(game => game.id).join(",");
  useEffect(() => {
    const control = new AbortController();
    let next = 0;
    let loaded = 0;
    if (games.length) motionLog("rocola · empieza precarga de fondos", { juegos: games.length });
    const work = async () => {
      while (!control.signal.aborted && next < games.length) {
        for (const url of backdropsOf(games[next++])) {
          if (pictures.has(url)) break;
          const image = await loadImage(url, control.signal);
          if (image) { await describe(image, url); loaded++; }
          if (image || control.signal.aborted) break;
        }
      }
    };
    const workers = Array.from({ length: AT_ONCE }, () => work());
    void Promise.all(workers).then(() => {
      if (games.length) motionLog(control.signal.aborted ? "rocola · precarga interrumpida" : "rocola · terminó precarga", { fondos: loaded, juegos: games.length });
    });
    return () => control.abort();
  }, [order]); // eslint-disable-line react-hooks/exhaustive-deps
}
