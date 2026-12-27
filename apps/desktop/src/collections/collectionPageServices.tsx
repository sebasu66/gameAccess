import { createContext, useContext, useMemo, type ReactNode } from "react";
import { genreLabels } from "../libraryGenres";
import type { CatalogGame } from "../types";
import type { Collection } from "./collections";

/** What every collection page shares (see CollectionPage.tsx): the one way to play, open a game and show its genres. */
export interface CollectionPageProps {
  collection: Collection;
  games: readonly CatalogGame[];
  onPlay?: (game: CatalogGame) => void | Promise<void>;
  onDetails?: (game: CatalogGame) => void;
  /** Si el jugador tiene el juego; sin esto, todos. */
  isOwned?: (game: CatalogGame) => boolean;
}

export interface CollectionPageServices {
  play: (game: CatalogGame) => void | Promise<void>;
  details: (game: CatalogGame) => void;
  genres: (game: CatalogGame) => string[];
  /** False en un juego que la colección muestra sin que el jugador lo tenga: no hay «Jugar», solo su ficha. */
  owned: (game: CatalogGame) => boolean;
}

/** Outside a page (the editor's preview) playing and opening do nothing, as before. */
const PREVIEW_SERVICES: CollectionPageServices = { play: () => undefined, details: () => undefined, genres: game => genreLabels(game.genres), owned: () => true };
const ServicesContext = createContext<CollectionPageServices>(PREVIEW_SERVICES);

/** What a page reads to start a game, open its sheet or show its genres: the same for every layout. */
export const useCollectionPage = (): CollectionPageServices => useContext(ServicesContext);

export function CollectionPageServicesProvider({ onPlay, onDetails, isOwned, children }: Pick<CollectionPageProps, "onPlay" | "onDetails" | "isOwned"> & { children: ReactNode }) {
  const services = useMemo<CollectionPageServices>(() => ({
    // Lo que no tiene no se puede iniciar: se abre su ficha.
    play: game => (isOwned?.(game) === false ? onDetails?.(game) : onPlay?.(game)),
    details: game => onDetails?.(game), genres: game => genreLabels(game.genres), owned: game => isOwned?.(game) !== false,
  }), [onPlay, onDetails, isOwned]);
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

