import { gsap } from "./gsap";
import "./burn-away.css";

/** The ash is a few dozen flecks: enough to read as a card falling apart, little enough to stay cheap. */
const FLECKS = 44;

/**
 * A card turns grey and burns away from the bottom up into ash: the store's dislike (DiscoverRate.tsx) and clearing the
 * notices (ActivityCenter.tsx). `host` is a positioned parent of `card`, where the flecks go. When it is over the card is
 * as it was before and `done` is called, which is what takes it away.
 */
export function burnAway(card: HTMLElement, host: HTMLElement, done: () => void, delay = 0): void {
  const box = card.getBoundingClientRect(), base = host.getBoundingClientRect();
  const layer = document.createElement("span");
  layer.className = "ga-burn-ash"; layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, { left: `${box.left - base.left}px`, top: `${box.top - base.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  host.append(layer);
  const flecks = Array.from({ length: FLECKS }, () => {
    const fleck = document.createElement("i");
    const size = 2 + Math.random() * 5;
    Object.assign(fleck.style, { left: `${Math.random() * 100}%`, top: `${Math.random() * 100}%`, width: `${size}px`, height: `${size * (0.6 + Math.random() * 0.8)}px` });
    layer.append(fleck);
    return { fleck, at: parseFloat(fleck.style.top) / 100 };
  });
  card.classList.add("is-ashing");
  const tl = gsap.timeline({ delay, onComplete: () => { layer.remove(); card.classList.remove("is-ashing"); card.style.removeProperty("--ga-ash"); card.style.removeProperty("filter"); done(); } });
  tl.to(card, { filter: "grayscale(1) brightness(.55) contrast(1.15)", duration: 0.35, ease: "power1.out" }, 0);
  tl.fromTo(card, { "--ga-ash": "0%" }, { "--ga-ash": "130%", duration: 1.05, ease: "power1.in" }, 0.25);
  // A fleck lifts off when the burn reaches it: the bottom ones first.
  for (const { fleck, at } of flecks) {
    tl.fromTo(fleck, { opacity: 0, y: 0, x: 0, scale: 1 }, { opacity: 0.9, duration: 0.08 }, 0.25 + (1 - at) * 0.75);
    tl.to(fleck, { y: -(30 + Math.random() * 70), x: 12 + Math.random() * 50, opacity: 0, scale: 0.3, rotation: Math.random() * 180, duration: 0.7 + Math.random() * 0.4, ease: "power1.out" }, 0.3 + (1 - at) * 0.75);
  }
}
