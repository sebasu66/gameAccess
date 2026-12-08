/**
 * Cards that reveal themselves in batches as they scroll into view. This follows GSAP's official
 * `ScrollTrigger.batch()` Advanced Demo (https://gsap.com/docs/v3/Plugins/ScrollTrigger/static.batch(),
 * https://codepen.io/GreenSock/pen/zYrxpmb) and keeps its values: start at `y: 100` and hidden; on enter
 * `to({opacity: 1, y: 0, stagger: 0.15, overwrite: true})` with `ease: "power3"`; on leave (down) set to
 * `y: -100` hidden, on leave back (up) set to `y: 100` hidden; and a `refreshInit` listener that puts `y`
 * back to 0 while ScrollTrigger measures, because the offset would throw off the positions.
 *
 * The effect and the speed are chosen (cardReveal.ts); the cards come out in a queue, a few at a time.
 * Adapted to the sliding window (only the cards near the screen are mounted): the cards that mount are added
 * to a batch and the ones that unmount lose their ScrollTrigger, instead of batching one fixed list. The
 * scroller is the grid's scroll container, not the window. With "reduce motion" nothing is hidden or moved.
 */
import { useLayoutEffect, useRef, type RefObject } from "react";
import { gsap, motionOk, ScrollTrigger } from "./gsap";
import { DEFAULT_REVEAL, dropCards, hideCard, revealCards, type RevealSettings } from "./cardReveal";

/** The cards inside the scroller's view that are still hidden: shown now. A card ScrollTrigger measured before the
 *  grid moved (a filter, the sliding window) never gets its onEnter while it sits in view, and would stay empty. */
function revealInView(scroller: HTMLElement, cards: Iterable<Element>, settings: RevealSettings): void {
  const view = scroller.getBoundingClientRect();
  const hidden = [...cards].filter(card => {
    if (Number(gsap.getProperty(card, "opacity")) >= 1) return false;
    // Where it sits without its hidden offset.
    const box = card.getBoundingClientRect(), offset = Number(gsap.getProperty(card, "y")) || 0;
    return box.bottom - offset > view.top && box.top - offset < view.bottom;
  }) as HTMLElement[];
  if (hidden.length) revealCards(hidden, scroller, settings);
}

/**
 * `settings` says which effect and how fast (motion/cardReveal.ts); the cards come out one at a time, never in a burst.
 * Changing them hides the cards in view again so the new effect plays.
 */
export function useBatchReveal(container: RefObject<HTMLElement>, selector: string, mounted: unknown, layout: unknown, settings: RevealSettings = DEFAULT_REVEAL): void {
  const triggers = useRef(new Map<Element, ScrollTrigger>());
  const current = useRef(settings);
  current.current = settings;

  // Every change of the mounted set: register the new cards, drop the ones that are gone.
  useLayoutEffect(() => {
    const host = container.current;
    const scroller = host?.closest<HTMLElement>(".library-section-scroll");
    if (!host || !scroller || !motionOk()) return;
    const known = triggers.current;
    for (const [element, trigger] of known) {
      if (!element.isConnected) { trigger.kill(); known.delete(element); dropCards([element as HTMLElement]); }
    }
    const fresh = [...host.querySelectorAll<HTMLElement>(selector)].filter(element => !known.has(element));
    if (!fresh.length) { ScrollTrigger.refresh(); revealInView(scroller, known.keys(), current.current); return; }
    // Set before the first paint, so a new card never flashes in its final place.
    fresh.forEach(element => hideCard(element, current.current));
    const created = ScrollTrigger.batch(fresh, {
      scroller,
      onEnter: batch => revealCards(batch as HTMLElement[], scroller, current.current),
      onLeave: batch => (batch as HTMLElement[]).forEach(element => hideCard(element, current.current, "before")),
      onEnterBack: batch => revealCards(batch as HTMLElement[], scroller, current.current),
      onLeaveBack: batch => (batch as HTMLElement[]).forEach(element => hideCard(element, current.current, "after")),
    });
    created.forEach((trigger, index) => known.set(fresh[index], trigger));
    // The cards that stayed may have moved with the new ones: measure again, and show what is in view.
    ScrollTrigger.refresh();
    revealInView(scroller, known.keys(), current.current);
  }, [mounted]); // eslint-disable-line react-hooks/exhaustive-deps

  // The grid moved (a group opened, a card changed group, another width): measure again.
  useLayoutEffect(() => {
    const scroller = container.current?.closest<HTMLElement>(".library-section-scroll");
    if (!triggers.current.size || !scroller) return;
    ScrollTrigger.refresh();
    revealInView(scroller, triggers.current.keys(), current.current);
  }, [layout]);

  // Another effect or speed: the cards in view start over with it, so the change is seen.
  const key = `${settings.effect}:${settings.speed}`;
  const lastKey = useRef(key);
  useLayoutEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    const scroller = container.current?.closest<HTMLElement>(".library-section-scroll");
    if (!scroller) return;
    const cards = [...triggers.current.keys()] as HTMLElement[];
    cards.forEach(element => hideCard(element, current.current));
    revealInView(scroller, cards, current.current);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    // From the demo: while ScrollTrigger measures, the cards go back to y: 0; returning the set reverts it after.
    // (GSAP's types say the listener returns void; the demo returns the set on purpose, so it is cast.)
    const reset = (() => gsap.set([...triggers.current.keys()], { y: 0 })) as unknown as () => void;
    ScrollTrigger.addEventListener("refreshInit", reset);
    const known = triggers.current;
    return () => {
      ScrollTrigger.removeEventListener("refreshInit", reset);
      dropCards(known.keys() as Iterable<HTMLElement>);
      for (const trigger of known.values()) trigger.kill();
      known.clear();
    };
  }, []);
}
