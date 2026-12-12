import { useState } from "react";
import type { CatalogGame } from "../types";
import { hasPieces, openCollectionStudio, type Collection, type CollectionPart } from "./collections";
import CollectionInspector, { GEAR_NODE } from "./inspector/CollectionInspector";
import PiecesInspector from "./inspector/PiecesInspector";
import SimpleInspector from "./inspector/SimpleInspector";

/**
 * Los ajustes de una colección: **siempre en el inspector**, la ventana flotante con el árbol arriba y las propiedades
 * abajo (Seba, 2026-12-10; se jubiló el panel del costado). Cada tipo de colección tiene su árbol.
 */
export default function CollectionSettings(props: { collection: Collection; part: CollectionPart; games: readonly CatalogGame[] }) {
  if (hasPieces(props.collection.layout)) return <PiecesInspector {...props} />;
  if (props.collection.mosaic) return <MosaicInspector {...props} />;
  return <SimpleInspector {...props} />;
}

function MosaicInspector({ collection, part, games }: { collection: Collection; part: string; games: readonly CatalogGame[] }) {
  const [node, setNode] = useState<string>(GEAR_NODE[part] ?? "root");
  return <CollectionInspector id={collection.id} games={games} node={node} onNode={setNode} onClose={() => openCollectionStudio(null)} />;
}
