import { useEffect, useMemo, useState } from "react";
import { queryCatalogCache, withParentalPolicy } from "../catalogCache";
import type { CatalogGame } from "../types";
import { gameKey, type Collection } from "./collections";

/**
 * Los juegos de una colección que el jugador **no tiene**, traídos del catálogo, cuando la colección pide mostrarlos
 * (`missing`; Seba, 2026-12-08). El control parental se les aplica igual que a una búsqueda: una colección puede
 * venir de un archivo o de la IA, no solo de lo que el jugador eligió.
 */
export function useMissingGames(collection: Pick<Collection, "games" | "missing"> | undefined, owned: readonly CatalogGame[]): readonly CatalogGame[] {
  const wanted = useMemo(() => {
    if (!collection?.missing) return "";
    const have = new Set(owned.map(gameKey));
    return collection.games.filter(key => !have.has(key)).join(",");
  }, [collection?.missing, collection?.games, owned]);
  const [found, setFound] = useState<{ key: string; games: readonly CatalogGame[] }>({ key: "", games: [] });
  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    const ids = wanted.split(",").map(Number);
    void queryCatalogCache({ ...withParentalPolicy({ limit: ids.length }), app_ids: ids })
      .then(result => { if (alive) setFound({ key: wanted, games: result.items }); })
      .catch(() => { /* sin catálogo no se muestran */ });
    return () => { alive = false; };
  }, [wanted]);
  return useMemo(() => {
    if (!wanted) return NONE;
    const want = new Set(wanted.split(",").map(Number));
    return found.games.filter(game => want.has(gameKey(game)));
  }, [wanted, found]);
}
const NONE: readonly CatalogGame[] = [];
