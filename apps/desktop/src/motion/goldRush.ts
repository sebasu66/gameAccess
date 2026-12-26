import { gsap } from "./gsap";

/**
 * A like, the opposite of the burn (burnAway.ts) and as big (Seba, 2026-12-15): the card shakes while it grows and
 * turns gold with light up to a white flash (Seba, 2026-12-19: the peak is white, not gold), then the gold star pops in its middle and flies to its corner, where it is stamped. `card` is
 * the card's art; the star (`.ga-rate-star`) is already its child, hidden while `data-liking` is on. When it is over
 * the card is as it was and `done` is called.
 */
export function goldRush(card: HTMLElement, done: () => void): void {
  const wash = document.createElement("span"), shine = document.createElement("span");
  wash.className = "ga-gold-rush"; shine.className = "ga-gold-rush-shine";
  const flash = document.createElement("span");
  flash.className = "ga-gold-rush-flash";
  for (const layer of [wash, shine, flash]) layer.setAttribute("aria-hidden", "true");
  card.append(wash, shine, flash);
  const star = card.querySelector<HTMLElement>(".ga-rate-star");
  const finish = () => {
    wash.remove(); shine.remove(); flash.remove();
    card.removeAttribute("data-liking");
    gsap.set(card, { clearProps: "transform,filter" });
    if (star) gsap.set(star, { clearProps: "transform,opacity" });
    done();
  };
  const tl = gsap.timeline({ onComplete: finish });
  // 1. It shakes while it grows, and lights up.
  tl.to(card, { scale: 1.08, duration: 0.5, ease: "power2.out" }, 0);
  tl.to(card, { keyframes: { rotation: [0, -2.5, 2.5, -2, 2, -1.2, 1.2, 0], x: [0, -2, 2, -2, 2, -1, 1, 0] }, duration: 0.6, ease: "none" }, 0);
  tl.to(card, { filter: "brightness(1.25) saturate(1.25)", duration: 0.45, ease: "power1.out" }, 0);
  // 2. It turns gold, and a band of light crosses it.
  tl.to(wash, { opacity: 0.85, duration: 0.45, ease: "power1.in" }, 0.05);
  tl.fromTo(shine, { opacity: 1, "--ga-rush-sweep": "-40%" }, { "--ga-rush-sweep": "140%", duration: 0.75, ease: "power2.inOut" }, 0.15);
  // The gold climbs to a white flash, which clears as the star pops.
  tl.to(flash, { opacity: 1, duration: 0.3, ease: "power2.in" }, 0.45);
  tl.to(card, { filter: "brightness(2) saturate(1)", duration: 0.3, ease: "power2.in" }, 0.45);
  tl.to(flash, { opacity: 0, duration: 0.45, ease: "power2.out" }, 0.85);
  tl.to(card, { filter: "brightness(1.25) saturate(1.25)", duration: 0.35, ease: "power2.out" }, 0.85);
  // 3. The star pops in the middle, then flies to its corner and is stamped there.
  if (star) {
    const box = card.getBoundingClientRect(), mark = star.getBoundingClientRect();
    const k = box.width / (card.offsetWidth || box.width);
    const dx = (box.left + box.width / 2 - (mark.left + mark.width / 2)) / k;
    const dy = (box.top + box.height / 2 - (mark.top + mark.height / 2)) / k;
    tl.fromTo(star, { x: dx, y: dy, scale: 0, rotation: -40, opacity: 1 }, { scale: 4, rotation: 0, duration: 0.38, ease: "back.out(2.4)" }, 0.8);
    tl.to(star, { x: 0, y: 0, scale: 1.4, rotation: 14, duration: 0.42, ease: "power3.in" }, 1.35);
    tl.to(star, { scale: 1, rotation: 0, duration: 0.3, ease: "back.out(3)" }, 1.77);
  }
  // 4. The card settles and the gold fades, leaving only the star.
  tl.to(card, { scale: 1, filter: "brightness(1) saturate(1)", duration: 0.45, ease: "power2.inOut" }, 1.5);
  tl.to([wash, shine], { opacity: 0, duration: 0.5, ease: "power1.out" }, 1.55);
}
