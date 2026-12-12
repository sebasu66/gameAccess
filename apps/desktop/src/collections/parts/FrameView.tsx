import { editAdorn, useAdornEditing } from "../../adorn/adorn";
import AdornStage from "../../adorn/AdornStage";
import { setMosaicFrame, type MosaicPart } from "../collections";
import { PartBackgroundView } from "./PartBackground";
import { FRAME_RATIO, type Frame } from "./frame";

export const frameKey = (id: string, part: string) => `${id}:${part}`;

/**
 * Un marco dibujado: el fondo y, encima, sus elementos con parallax. Mientras se edita (`frameKey` en `useAdornEditing`)
 * cada elemento se elige y se arrastra con el mouse; `mirror` es la columna de la derecha, con las imágenes invertidas.
 */
export default function FrameView({ id, part, frame, mirror = false, blueprint = false }: { id: string; part: Exclude<MosaicPart, "grid">; frame: Frame; mirror?: boolean; blueprint?: boolean }) {
  const key = frameKey(id, part);
  const editing = useAdornEditing();
  const open = editing?.key === key;
  const save = (adorn: Frame["adorn"]) => { setMosaicFrame(id, part, { ...frame, adorn }); };
  return <>
    <span className="ga-part-bgwrap" data-edge={frame.fadeEdge ?? (part === "banner" ? "bottom" : mirror ? "left" : "right")} style={{ "--ga-part-fade": `${frame.fade ?? 0}%` } as React.CSSProperties}><PartBackgroundView bg={frame.bg} /></span>
    <AdornStage introKey={part} adorn={frame.adorn} ratio={part === "banner" ? FRAME_RATIO.banner : FRAME_RATIO.side} mirror={mirror} placeholders={open || blueprint}
      selected={open ? editing.layer : undefined} onSelect={open ? layer => editAdorn({ key, layer }) : undefined}
      onMove={open ? (layer, x, y) => save({ ...frame.adorn, layers: frame.adorn.layers.map(item => item.id === layer ? { ...item, x, y } : item) }) : undefined} />
  </>;
}
