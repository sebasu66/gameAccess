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
}

export interface CollectionPageServices {
  play: (game: CatalogGame) => void | Promise<void>;
  details: (game: CatalogGame) => void;
  genres: (game: CatalogGame) => string[];
}

/** Outside a page (the editor's preview) playing and opening do nothing, as before. */
const PREVIEW_SERVICES: CollectionPageServices = { play: () => undefined, details: () => undefined, genres: game => genreLabels(game.genres) };
const ServicesContext = createContext<CollectionPageServices>(PREVIEW_SERVICES);

/** What a page reads to start a game, open its sheet or show its genres: the same for every layout. */
export const useCollectionPage = (): CollectionPageServices => useContext(ServicesContext);

export function CollectionPageServicesProvider({ onPlay, onDetails, children }: Pick<CollectionPageProps, "onPlay" | "onDetails"> & { children: ReactNode }) {
  const services = useMemo<CollectionPageServices>(() => ({
    play: game => onPlay?.(game), details: game => onDetails?.(game), genres: game => genreLabels(game.genres),
  }), [onPlay, onDetails]);
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

