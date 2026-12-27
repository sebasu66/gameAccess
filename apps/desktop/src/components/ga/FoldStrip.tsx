import { useRef, type CSSProperties, type ReactNode } from "react";
import "./fold-strip.css";

export interface GaFoldItem { id: string | number; label: string; src: string; aspect: number }

/**
 * Pictures as upright slanted bars, side by side on one plane and all the same height, like the strips of the Game
 * Access home page (docs/GUI_DESIGN.md §4.67, Seba, 2026-12-12): the open one is wide, in the middle and seen whole;
 * the others are thin bars that fill the room left at its sides. The order goes round. A tap on a bar opens it; a tap on
 * the open one calls `onOpen`. Who uses it decides which one is open (and whether it moves on its own).
 */
export function GaFoldStrip({ items, active, onSelect, onOpen, openLabel, title }: {
  items: readonly GaFoldItem[]; active: number; onSelect: (index: number) => void; onOpen: (index: number) => void; openLabel: string; /** Laid over the open picture: its logo, or its name. */ title?: ReactNode;
}) {
  const count = items.length, middle = Math.floor((count - 1) / 2);
  const before = useRef(new Map<GaFoldItem["id"], number>());
  return <div className="ga-fold" style={{ "--ga-fold-count": count } as CSSProperties}>
    {items.map((item, index) => {
      const slot = (index - active + middle + count) % count;
      // A bar that goes round from one end to the other jumps there: sliding, it would cross the whole strip.
      const jumps = Math.abs(slot - (before.current.get(item.id) ?? slot)) > count / 2;
      before.current.set(item.id, slot);
      const on = slot === middle;
      return <button key={item.id} type="button" className="ga-fold-item" data-active={on || undefined} data-after={slot > middle || undefined} data-jumps={jumps || undefined}
        aria-current={on || undefined} aria-label={on ? `${openLabel}: ${item.label}` : item.label} title={item.label}
        style={{ "--ga-fold-aspect": item.aspect, "--ga-fold-slot": slot, "--ga-fold-art": `url("${item.src}")` } as CSSProperties}
        onClick={() => (on ? onOpen(index) : onSelect(index))}>
        <img src={item.src} alt="" draggable={false} />
        {on && title ? <span className="ga-fold-title" aria-hidden="true">{title}</span> : null}
      </button>;
    })}
  </div>;
}
