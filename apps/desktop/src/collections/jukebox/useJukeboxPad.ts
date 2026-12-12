import { useEffect, useRef, useState } from "react";

export interface PadActions { genre: (by: number) => void; game: (by: number) => void; play: () => void; video: () => void; volume: (by: number) => void }

/** Los botones de un mando estándar (Xbox): A, X, los dos hombros, los dos gatillos y la cruceta arriba y abajo. */
const BUTTONS: ReadonlyArray<[number, boolean, (actions: PadActions) => void]> = [
  [0, false, actions => actions.play()],
  [2, false, actions => actions.video()],
  [4, true, actions => actions.genre(-1)],
  [5, true, actions => actions.genre(1)],
  [6, true, actions => actions.game(-1)],
  [7, true, actions => actions.game(1)],
  [12, true, actions => actions.volume(.1)],
  [13, true, actions => actions.volume(-.1)],
];

const connected = () => Array.from(navigator.getGamepads?.() ?? []).find(item => item?.connected && item.mapping === "standard");
/** Dejando apretado un hombro o un gatillo, sigue girando: cuánto espera antes de repetir y cada cuánto. */
const FIRST_MS = 420, AGAIN_MS = 170;
/** Cuánto quedan las ayudas a la vista después de tocar el mando. */
const HELP_MS = 6000;
/** Hasta cuándo se ven las ayudas. Fuera del componente por lo mismo que lo de abajo. */
let helpUntil = 0;
/** Cuándo le toca repetir a cada botón apretado. Fuera del componente: la ficha se rearma al cambiar de juego. */
const held = new Map<number, number>();

/**
 * La rocola con joystick (Seba, 2026-12-10): los hombros cambian de género, los gatillos de juego, A juega, X pone o
 * pausa el video y la cruceta le sube y baja el volumen. Devuelve si hay que mostrar las ayudas: sí por un rato cada vez
 * que se toca un botón o se mueve una palanca.
 */
export function useJukeboxPad(actions: PadActions): boolean {
  const [help, setHelp] = useState(() => performance.now() < helpUntil);
  const latest = useRef(actions);
  latest.current = actions;
  useEffect(() => {
    let frame = 0, idle = 0;
    const tick = (now: number) => {
      const pad = connected();
      if (pad && document.hasFocus() && (pad.buttons.some(button => button.pressed) || pad.axes.some(axis => Math.abs(axis) > .5))) helpUntil = performance.now() + HELP_MS;
      setHelp(performance.now() < helpUntil);
      // Con un diálogo abierto o la ventana atrás, el mando es de otro.
      const mine = pad && document.hasFocus() && !document.querySelector('[aria-modal="true"]');
      if (mine) for (const [index, repeats, run] of BUTTONS) {
        if (!pad.buttons[index]?.pressed) { held.delete(index); continue; }
        const next = held.get(index);
        if (next === undefined) { held.set(index, now + FIRST_MS); run(latest.current); }
        else if (repeats && now >= next) { held.set(index, now + AGAIN_MS); run(latest.current); }
      }
      if (pad) frame = requestAnimationFrame(tick);
      else idle = window.setTimeout(() => { frame = requestAnimationFrame(tick); }, 300);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(idle); };
  }, []);
  return help;
}
