import { useAdornEditing } from "../adorn/adorn";
import CollectionAdorn, { adornKey } from "../adorn/CollectionAdorn";
import { characterArt } from "./characters";
import CollectionGear from "./CollectionGear";
import type { Collection } from "./collections";
import "./collection-scene.css";

/**
 * La distribución «con panel» de una colección (Seba, 2026-11-27): a la izquierda, el panel vertical alto —el mismo
 * que antes usaba la navegación de escena—, con la imagen que el jugador le puso, su humo y el nombre de la
 * colección escrito de abajo hacia arriba; a la derecha, los juegos.
 *
 * El humo y el resplandor son los de la escena: salen de los mismos tokens (`--ga-scene-smoke-*`), no de valores
 * escritos acá. **Nunca abre vacío**: sin imagen propia ni personaje elegido, entra el primero de los que vienen
 * con la aplicación.
 */
export default function CollectionScene({ collection }: { collection: Collection }) {
  // Abre siempre con alguien: la imagen propia si la pusieron, y si no, el personaje elegido o el primero de los
  // que vienen con la aplicación (characters.ts, Seba 2026-11-27).
  const art = collection.art ?? characterArt(collection.character);
  const composing = useAdornEditing()?.key === adornKey(collection, "side");
  const adorned = composing || Boolean(collection.adorn?.side?.layers.length);
  return <>
    <CollectionGear collection={collection} part="panel" className="ga-col-gear-scene" />
    <aside className="ga-col-scene" data-adorned={adorned || undefined} aria-hidden={!adorned}>
    <span className="ga-col-scene-glow" />
    {adorned ? <CollectionAdorn collection={collection} slot="side" /> : <>
      {art ? <img className="ga-col-scene-art" src={art} alt="" draggable={false} /> : null}
      <span className="ga-col-scene-smoke"><i /><b /></span>
    </>}
    <span className="ga-col-scene-word"><span>{collection.name}</span></span>
  </aside></>;
}
