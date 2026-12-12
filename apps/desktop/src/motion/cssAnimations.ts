/** Waits for the browser's animations, including their delays. Removing the element releases the wait. */
export function waitForCssAnimations(element: Element, name?: string): Promise<unknown> {
  const animations = element.getAnimations({ subtree: true }).filter(animation =>
    animation instanceof CSSAnimation && (!name || animation.animationName === name));
  return Promise.allSettled(animations.map(animation => animation.finished));
}
