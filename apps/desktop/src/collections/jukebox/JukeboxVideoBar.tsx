import { MonitorPlay, Pause, Play, Repeat, Volume2, VolumeX } from "lucide-react";
import { GaIconButton } from "../../components/ga/Buttons";
import { useI18n } from "../../i18n";
import { JukeboxPadKey } from "./JukeboxPadHelp";

/** Cómo se ven los videos; vale para todos los juegos, así que se guarda en la rocola y no en cada ficha. */
export interface VideoOptions { loop: boolean; show: boolean; muted: boolean; volume: number }
export const VIDEO_OPTIONS: VideoOptions = { loop: false, show: false, muted: false, volume: 1 };

/**
 * Los controles del video (Seba, 2026-12-10): sueltos, abajo a la derecha, sobre un degradé que solo está detrás de
 * ellos para no quitarle lugar al juego. Sin video quedan presentación y repetir.
 */
export default function JukeboxVideoBar({ video, playing, options, onOptions, onToggle }: {
  video: boolean; playing: boolean; options: VideoOptions; onOptions: (change: Partial<VideoOptions>) => void; onToggle: () => void;
}) {
  const { t } = useI18n();
  const { loop, show, muted, volume } = options;
  const silent = muted || !volume;
  return <div className="ga-juke-controls">
    {video ? <>
      <GaIconButton className="ga-juke-sound" tip icon={playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
        label={t(playing ? "colJukeVideoStop" : "colJukeVideoPlay")} onClick={onToggle} />
      <GaIconButton className="ga-juke-sound" tip icon={silent ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
        label={t(silent ? "colJukeSoundOn" : "colJukeSoundOff")} onClick={() => onOptions(silent ? { muted: false, volume: volume || 1 } : { muted: true })} />
      <input className="ga-juke-volume" type="range" min={0} max={1} step={0.05} tabIndex={-1} value={silent ? 0 : volume} aria-label={t("colJukeVolume")}
        onChange={event => onOptions({ volume: Number(event.target.value), muted: false })} />
      <JukeboxPadKey button="dpad" />
    </> : null}
    <GaIconButton className="ga-juke-sound" tip icon={<MonitorPlay size={18} aria-hidden="true" />} label={t("colJukeShow")} pressed={show} onClick={() => onOptions({ show: !show })} />
    <GaIconButton className="ga-juke-sound" tip icon={<Repeat size={18} aria-hidden="true" />} label={t("colJukeLoop")} pressed={loop} onClick={() => onOptions({ loop: !loop })} />
  </div>;
}
