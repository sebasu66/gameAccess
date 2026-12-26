import { useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { Check, Eraser, ImagePlus, Images, RotateCcw } from "lucide-react";
import SteamGridDialog from "../../adorn/SteamGridDialog";
import GaFloat from "../../components/ga/FloatPanel";
import { GaPropButton, GaPropButtons, GaPropGroup, GaPropSelect, GaPropSlider } from "../../components/ga/Props";
import { imageToDataUrl, resetSlantArt, setSlantArt, type SlantArtEdit } from "../../components/ga/slantArt";
import { useRemoveBackground } from "../../adorn/useRemoveBackground";
import { ADORN_BLENDS } from "../../adorn/adorn";
import { BLEND } from "../../adorn/AdornLayers";
import { useI18n } from "../../i18n";
import { pickPicture } from "../pickPicture";

const clampZoom = (zoom: number) => Math.min(4, Math.max(.3, zoom));

/**
 * Cambiar y acomodar una imagen de la rocola —la del género o el fondo de un juego—: se elige un archivo (o, para un
 * juego, una de SteamGridDB) y se arrastra o se ajusta con los controles. Se guarda en este equipo, con el mismo almacén
 * que las imágenes de las franjas.
 */
export default function JukeboxArtEditor({ artKey, panel, title, hint, dragClassName, maxWidth, game, edit, onClose }: {
  artKey: string;
  /** El nombre con el que el panel recuerda dónde quedó. */
  panel: string;
  title: string; hint: string;
  /** La zona que se arrastra: ocupa el mismo lugar que la imagen. */
  dragClassName: string;
  /** Hasta qué ancho se guarda un archivo propio. */
  maxWidth: number;
  /** El juego del que se pueden traer imágenes de SteamGridDB. */
  game?: { appId: number; name: string };
  edit?: SlantArtEdit; onClose: () => void;
}) {
  const { t } = useI18n();
  const [grid, setGrid] = useState(false);
  const use = (src: string) => setSlantArt(artKey, { src, dx: 0, dy: 0, zoom: 1 });
  const picker = useRef<HTMLInputElement>(null);
  const takeFile = (file: File | undefined) => { if (file?.type.startsWith("image/")) void imageToDataUrl(file, maxWidth).then(use).catch(() => undefined); };
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const cutout = useRemoveBackground();
  const now = { dx: edit?.dx ?? 0, dy: edit?.dy ?? 0, zoom: edit?.zoom ?? 1, rotate: edit?.rotate ?? 0, saturate: edit?.saturate ?? 100, blend: edit?.blend ?? "normal" };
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

  // Sus flechas y su rueda mueven los controles, no los diales.
  return <div onKeyDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
    <div className={dragClassName} aria-hidden="true" onPointerDown={press} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onWheel={wheel} />
    <GaFloat id={panel} variant="inspector" title={title} onClose={onClose}>
      <GaPropGroup title={t("slantImage")}>
        <GaPropSlider label={t("slantZoom")} min={30} max={400} step={5} value={Math.round(now.zoom * 100)} onChange={zoom => place({ zoom: zoom / 100 })} />
        <GaPropSlider label={t("slantMoveX")} min={-100} max={100} step={1} value={Math.round(now.dx)} onChange={dx => place({ dx })} />
        <GaPropSlider label={t("slantMoveY")} min={-100} max={100} step={1} value={Math.round(now.dy)} onChange={dy => place({ dy })} />
        <GaPropSlider label={t("adornRotate")} min={-180} max={180} step={1} value={Math.round(now.rotate)} onChange={rotate => place({ rotate })} />
        <GaPropSlider label={t("adornSaturate")} min={0} max={300} step={1} value={Math.round(now.saturate)} onChange={saturate => place({ saturate })} />
        <GaPropSelect label={t("adornBlend")} value={now.blend} options={ADORN_BLENDS.map(value => ({ value, label: t(BLEND[value]) }))} onChange={blend => place({ blend })} />
        <GaPropButtons>
          {edit?.src ? <GaPropButton icon={<Eraser size={14} aria-hidden="true" />} onClick={() => cutout.run(edit.src!, src => place({ src }))}>{t("bgRemoveAction")}</GaPropButton> : null}
          {game ? <GaPropButton icon={<Images size={14} aria-hidden="true" />} onClick={() => setGrid(true)}>{t("colGridPickButton")}</GaPropButton> : null}
          <GaPropButton icon={<ImagePlus size={14} aria-hidden="true" />} onClick={() => void pickPicture(picker.current, t("artImagesFilter"), takeFile)}>{t("slantChangeImage")}</GaPropButton>
          {edit ? <GaPropButton icon={<RotateCcw size={14} aria-hidden="true" />} onClick={() => resetSlantArt(artKey)}>{t("slantResetImage")}</GaPropButton> : null}
          <GaPropButton tone="primary" icon={<Check size={14} aria-hidden="true" />} onClick={onClose}>{t("editDone")}</GaPropButton>
        </GaPropButtons>
        <p className="ga-hint">{hint}</p>
      </GaPropGroup>
    </GaFloat>
    <input ref={picker} type="file" accept="image/*" hidden onChange={event => {
      takeFile(event.target.files?.[0]);
      event.target.value = "";
    }} />
    {cutout.dialog}
    {grid && game ? <SteamGridDialog game={game} onPick={url => { setGrid(false); use(url); }} onClose={() => setGrid(false)} /> : null}
  </div>;
}
