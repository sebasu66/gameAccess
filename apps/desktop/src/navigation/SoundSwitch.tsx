import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Volume1, Volume2, VolumeX } from "lucide-react";
import { SCREEN_CHANGE_EVENT } from "../appScreen";
import { useI18n } from "../i18n";
import { SOUND_MODES, setSoundMode, useSoundMode } from "../soundPolicy";
import Megaphone from "../components/ga/Megaphone";
import "./sound-switch.css";

const ICON = { always: Volume2, rare: Volume1, silent: VolumeX } as const;
const NAME = { always: "soundAlways", rare: "soundRare", silent: "soundSilent" } as const;
const HINT = { always: "soundAlwaysHint", rare: "soundRareHint", silent: "soundSilentHint" } as const;
const LEAVE_MS = 450;
const LEVEL = { always: 2, rare: 1, silent: 0 } as const;

/**
 * El parlantito del pie (Seba, 2026-12-11), al lado del plan: dice cómo suena la aplicación y, al tocarlo, abre un
 * formulario chico con los tres modos y una línea de qué es cada uno (soundPolicy.ts). Siempre = suena cada vez; solo al navegar = la apertura
 * de la aplicación y de las colecciones; silencio = nada suena ni se carga.
 */
export default function SoundSwitch() {
  const { t } = useI18n();
  const mode = useSoundMode();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const Icon = ICON[mode];
  // Con el mouse, alejarse lo cierra (Seba). La espera deja cruzar el hueco entre el parlantito y el panel.
  const leaving = useRef<number>();
  const stay = () => window.clearTimeout(leaving.current);
  const leave = (event: { pointerType: string }) => {
    stay();
    if (event.pointerType === "mouse") leaving.current = window.setTimeout(() => setOpen(false), LEAVE_MS);
  };
  useEffect(() => stay, [open]);

  // Se cierra con Escape, con un clic afuera, al alejar el mouse o al irse a otra pantalla; el parlantito mismo lo abre y lo cierra.
  useEffect(() => {
    if (!open) return;
    const press = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
    const close = () => setOpen(false);
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener(SCREEN_CHANGE_EVENT, close);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener(SCREEN_CHANGE_EVENT, close);
    };
  }, [open]);

  return <>
    <button ref={button} type="button" className="ga-nav-status-item ga-nav-sound" data-sound={mode} aria-expanded={open} aria-haspopup="dialog"
      onClick={() => setOpen(was => !was)} onPointerEnter={stay} onPointerLeave={leave} title={t(HINT[mode])} aria-label={`${t("soundLabel")}: ${t(NAME[mode])}`}>
      <Icon aria-hidden="true" /><b>{t(NAME[mode])}</b>
    </button>
    {open ? createPortal(<aside ref={panel} onPointerEnter={stay} onPointerLeave={leave} className="ga-panel ga-sound-panel" role="dialog" aria-label={t("soundTitle")}>
      <div className="ga-stack">
        <h3 className="ga-heading">{t("soundTitle")}</h3>
        <div className="ga-midsheet-choice" role="radiogroup" aria-label={t("soundTitle")}>
          {SOUND_MODES.map(one => <button key={one} type="button" role="radio" aria-checked={mode === one} onClick={() => setSoundMode(one)}><Megaphone level={LEVEL[one]} />{t(NAME[one])}</button>)}
        </div>
        <ul className="ga-sound-modes">{SOUND_MODES.map(one => <li key={one} className="ga-hint"><b>{t(NAME[one])}:</b> {t(HINT[one])}</li>)}</ul>
      </div>
    </aside>, document.body) : null}
  </>;
}
