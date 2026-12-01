import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import "./nav-card.css";

/** El color de una ficha; cuál es cada uno lo dice el sabor. */
export type GaNavCardTone = "amber" | "rose" | "teal";

/**
 * Una ficha de navegación (docs/GUI_DESIGN.md §4.59): dice a dónde lleva y nada más —su ilustración, su dibujo, un
 * título y una línea—. Toda la ficha es el botón. La letra se mide con la ficha, no con la ventana, así nunca la
 * desborda. Sin ilustración todavía, queda su color con el dibujo en grande.
 */
export function GaNavCard({ tone, icon, title, text, art, onOpen }: {
  tone: GaNavCardTone;
  icon: ReactNode;
  title: string;
  text: string;
  art?: string;
  onOpen: () => void;
}) {
  return <button type="button" className="ga-nav-card" data-tone={tone} data-art={art ? true : undefined} aria-haspopup="dialog" onClick={onOpen}>
    <span className="ga-nav-card-face">
      {art ? <img className="ga-nav-card-art" src={art} alt="" draggable={false} /> : <span className="ga-nav-card-ghost" aria-hidden="true">{icon}</span>}
      <span className="ga-nav-card-shade" />
      <span className="ga-nav-card-icon" aria-hidden="true">{icon}</span>
      <span className="ga-nav-card-words">
        <span className="ga-nav-card-title">{title}</span>
        <span className="ga-nav-card-text">{text}</span>
      </span>
      <span className="ga-nav-card-go" aria-hidden="true"><ChevronRight /></span>
    </span>
  </button>;
}
