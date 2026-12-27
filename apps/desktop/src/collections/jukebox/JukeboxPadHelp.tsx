import { ArrowUpDown } from "lucide-react";
import "../../big-picture.css";

/** Las cuatro teclas que van sobre los diales: los hombros en las puntas del de géneros, los gatillos en las del de juegos. */
const ON_DIALS = ["LB", "RB", "LT", "RT"];

/**
 * Un botón del mando, puesto sobre lo que maneja (Seba, 2026-12-10). Usa las teclas redondas del modo pantalla grande.
 * Está siempre en su lugar y se ve solo un rato después de tocar el mando.
 */
export function JukeboxPadKey({ button, where }: { button: "A" | "X" | "dpad" | string; where?: string }) {
  const tone = button === "A" ? "is-a" : button === "X" ? "is-x" : "";
  return <span className={`ga-pad-key ga-juke-padkey ${tone} ${where ?? ""}`} aria-hidden="true">
    {button === "dpad" ? <ArrowUpDown size={13} strokeWidth={2.8} /> : button}
  </span>;
}

/** Las teclas de los diales y la señal que enciende todas las ayudas (`shown`). */
export default function JukeboxPadHelp({ shown }: { shown: boolean }) {
  return <>
    <span hidden data-pad-help={shown || undefined} />
    {ON_DIALS.map(button => <JukeboxPadKey key={button} button={button} where={`ga-juke-dialkey is-${button.toLowerCase()}`} />)}
  </>;
}
