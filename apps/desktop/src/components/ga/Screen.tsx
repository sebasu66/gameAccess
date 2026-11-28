import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import GaContent from "./Content";
import { gsap, motionOk } from "../../motion/gsap";
import { bornVisible, type AppScreen } from "../../appScreen";

/**
 * A screen (docs/GUI_DESIGN.md §0b and §4.12): it fills the app's area inside the frame, above the games, with no
 * backdrop and no close button. Header like a panel's (eyebrow, Bebas title, subtitle), then its content, centred.
 * It is born hidden: the change of mode (appScreen.ts, through the transition queue) brings it in from below.
 * Menos la del arranque: a ésa no la trae ningún cambio de modo, así que nace visible o no se vería nunca
 * (Seba, 2026-11-28: la aplicación abre directamente donde tiene que abrir).
 */
export default function GaScreen({ id, mode, title, subtitle, className, children }: { id: string; mode: Exclude<AppScreen, "games">; title: string; subtitle?: string; className?: string; children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => { if (root.current && motionOk() && !bornVisible(mode)) gsap.set(root.current, { opacity: 0 }); }, [mode]);
  return createPortal(<section ref={root} className={className ? `ga-screen ${className}` : "ga-screen"} aria-labelledby={`${id}-title`} data-screen={id} data-mode={mode}>
    <header className="ga-screen-head"><span className="eyebrow">GAME ACCESS</span><h2 id={`${id}-title`} className="ga-heading">{title}</h2>{subtitle ? <p className="ga-hint">{subtitle}</p> : null}</header>
    {/* El contenedor maestro: una sola estructura para el contenido de todas las pantallas (Content.tsx). */}
    <GaContent className="ga-screen-body">{children}</GaContent>
  </section>, document.body);
}
