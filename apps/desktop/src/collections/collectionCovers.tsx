import { createContext, useContext, type ReactNode } from "react";
import type { Collection } from "./collections";

/**
 * Portadas propias de una colección (Seba, 2026-12-05): dentro de la página de esa colección, un juego muestra la
 * portada que la colección le puso; la ficha general y las demás colecciones siguen con la del juego. `OwnArt`
 * (gameImages.tsx) la lee de acá antes que la ficha del juego.
 */
const Covers = createContext<Readonly<Record<string, string>> | undefined>(undefined);

export const CollectionCoversProvider = ({ collection, children }: { collection?: Collection | null; children: ReactNode }) =>
  <Covers.Provider value={collection?.covers}>{children}</Covers.Provider>;

/** La portada que la colección abierta le puso a este juego, si le puso una. */
export const useCollectionCover = (key: string): string | undefined => useContext(Covers)?.[key];
