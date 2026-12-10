import { useRef, type PointerEvent, type WheelEvent } from "react";
import { Check, ImagePlus, RotateCcw } from "lucide-react";
import GaFloat from "../../components/ga/FloatPanel";
import { GaPropButton, GaPropButtons, GaPropGroup, GaPropSlider } from "../../components/ga/Props";
import { imageToDataUrl, resetSlantArt, setSlantArt, type SlantArtEdit } from "../../components/ga/slantArt";
import { useI18n } from "../../i18n";

const clampZoom = (zoom: number) => Math.min(4, Math.max(.3, zoom));

/**
 * Cambiar y acomodar la imagen de un género: se elige un archivo (mejor sin fondo) y se arrastra sobre la esquina o se
 * ajusta con los controles. Se guarda en este equipo, con el mismo almacén que las imágenes de las franjas.
 */
export default function JukeboxArtEditor({ artKey, genre, edit, onClose }: { artKey: string; genre: string; edit?: SlantArtEdit; onClose: () => void }) {
  const { t } = useI18n();
  const picker = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const now = { dx: edit?.dx ?? 0, dy: edit?.dy ?? 0, zoom: edit?.zoom ?? 1 };
  const place = (patch: Partial<SlantArtEdit>, save = true) => setSlantArt(artKey, { ...now, ...patch }, save);

  const press = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, dx: now.dx, dy: now.dy };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const from = drag.current;
    if (!from) return;
    const box = event.currentTarget;
    place({ dx: from.dx + (event.clientX - from.x) / box.clientWidth * 100, dy: from.dy + (event.clientY - from.y) / box.clientHeight * 100 }, false);
  };
  const release = () => { if (drag.current) setSlantArt(artKey, {}); drag.current = null; };
  const wheel = (event: WheelEvent) => { event.stopPropagation(); place({ zoom: clampZoom(now.zoom * Math.exp(-event.deltaY * .002)) }); };

  // Sus flechas mueven los controles, no los diales.
  return <div onKeyDown={event => event.stopPropagation()}>
    <div className="ga-juke-art-drag" aria-hidden="true" onPointerDown={press} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onWheel={wheel} />
    <GaFloat id="rocola-imagen" variant="inspector" title={t("colJukeArtTitle", { genre })} onClose={onClose}>
      <GaPropGroup title={t("slantImage")}>
        <GaPropSlider label={t("slantZoom")} min={30} max={400} step={5} value={Math.round(now.zoom * 100)} onChange={zoom => place({ zoom: zoom / 100 })} />
        <GaPropSlider label={t("slantMoveX")} min={-100} max={100} step={1} value={Math.round(now.dx)} onChange={dx => place({ dx })} />
        <GaPropSlider label={t("slantMoveY")} min={-100} max={100} step={1} value={Math.round(now.dy)} onChange={dy => place({ dy })} />
        <GaPropButtons>
          <GaPropButton icon={<ImagePlus size={14} aria-hidden="true" />} onClick={() => picker.current?.click()}>{t("slantChangeImage")}</GaPropButton>
          {edit ? <GaPropButton icon={<RotateCcw size={14} aria-hidden="true" />} onClick={() => resetSlantArt(artKey)}>{t("slantResetImage")}</GaPropButton> : null}
          <GaPropButton tone="primary" icon={<Check size={14} aria-hidden="true" />} onClick={onClose}>{t("editDone")}</GaPropButton>
        </GaPropButtons>
        <p className="ga-hint">{t("colJukeArtHint")}</p>
      </GaPropGroup>
    </GaFloat>
    <input ref={picker} type="file" accept="image/*" hidden onChange={event => {
      const file = event.target.files?.[0];
      if (file?.type.startsWith("image/")) void imageToDataUrl(file, 900).then(src => setSlantArt(artKey, { src, dx: 0, dy: 0, zoom: 1 })).catch(() => undefined);
      event.target.value = "";
    }} />
  </div>;
}
