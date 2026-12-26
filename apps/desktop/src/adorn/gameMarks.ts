import { useEffect, useState } from "react";
import { shortAbout } from "../BigPlayConfirm";
import { genreConceptIds, genreLabel } from "../libraryGenres";
import { getSteamStoreMetadata } from "../native";
import type { CatalogGame } from "../types";

/**
 * Las **marcas del juego** (Seba, 2026-12-17): dentro de un texto que pertenece a un juego (una franja, un tomo, una
 * miniatura) se escribe `GAME.TITLE` y se reemplaza por el dato de ese juego. El mismo texto sirve para todos los juegos.
 * Sin juego (un mosaico, un banner) la marca queda como está; un dato que el juego no tiene queda vacío.
 */
export const GAME_MARKS = ["TITLE", "SHORT_DESC", "DESCRIPTION", "GENRE", "GENRES", "YEAR", "DEVELOPER"] as const;
export type GameMark = (typeof GAME_MARKS)[number];
export const markText = (mark: GameMark) => `GAME.${mark}`;
export const hasGameMarks = (text: string | undefined) => Boolean(text && /GAME\.[A-Z_]+/.test(text));

/** Lo que Steam aporta además de la ficha: descripción corta y larga (ya sin etiquetas). */
export interface GameExtra { short?: string; long?: string }
const plain = (html: unknown) => typeof html === "string" ? html.replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim() : "";

export function gameFields(game: CatalogGame, extra: GameExtra = {}): Record<GameMark, string> {
  const ids = genreConceptIds(game.genres);
  const short = extra.short || shortAbout(game);
  return {
    TITLE: game.name, SHORT_DESC: short, DESCRIPTION: extra.long || short,
    GENRE: ids[0] ? genreLabel(ids[0]) : "", GENRES: ids.map(genreLabel).join(", "),
    YEAR: (game.release_date ?? "").match(/\d{4}/)?.[0] ?? "", DEVELOPER: game.developers?.[0] ?? "",
  };
}

/** Reemplaza las marcas del texto por los datos del juego; sin juego, lo deja igual. */
export function fillGameMarks(text: string, game: CatalogGame | null | undefined, extra?: GameExtra): string {
  if (!game || !hasGameMarks(text)) return text;
  const fields = gameFields(game, extra);
  return text.replace(/GAME\.([A-Z_]+)/g, (whole, name: string) => (GAME_MARKS as readonly string[]).includes(name) ? fields[name as GameMark] : whole);
}

/** Lo que Steam dice del juego, para las marcas largas; solo se pide si el texto lleva marcas. */
export function useGameExtra(game: CatalogGame | null | undefined, wanted: boolean): GameExtra {
  const [found, setFound] = useState<{ id: number } & GameExtra | null>(null);
  const appId = game?.app_id;
  useEffect(() => {
    let alive = true;
    if (wanted && appId) void getSteamStoreMetadata(appId).then(raw => {
      if (alive) setFound({ id: appId, short: plain(raw?.short_description) || undefined, long: plain(raw?.about_the_game ?? raw?.detailed_description).slice(0, 700) || undefined });
    }).catch(() => { /* quedan los de la ficha */ });
    return () => { alive = false; };
  }, [wanted, appId]);
  return found && found.id === appId ? found : {};
}
