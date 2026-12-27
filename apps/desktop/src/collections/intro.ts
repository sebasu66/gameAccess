/**
 * La entrada de una colección (Seba, 2026-12-05): una línea de tiempo de pasos que se corre cada vez que se abre la
 * página. Cada paso anima una parte (banner, columnas, fondo de la grilla, los juegos) o un elemento de un marco
 * (`<parte>:<id del elemento>`) con un efecto, un momento de arranque y una duración; los que se solapan en el tiempo
 * corren a la vez. Se dibuja con la API de animaciones de la web sobre `translate`, `scale`, `opacity` y `clip-path`, que
 * no pisan el `transform` y el `filter` de cada elemento ni su parallax; al terminar, todo queda como estaba.
 */
export const INTRO_EFFECTS = ["fade", "slide-left", "slide-right", "slide-up", "slide-down", "zoom-in", "zoom-out", "wipe"] as const;
export type IntroEffect = (typeof INTRO_EFFECTS)[number];
export const INTRO_EASES = ["smooth", "soft", "snap", "bounce"] as const;
export type IntroEase = (typeof INTRO_EASES)[number];
export const INTRO_PARTS = ["banner", "left", "right", "grid", "games"] as const;
const EASING: Record<IntroEase, string> = { smooth: "cubic-bezier(.22,.61,.36,1)", soft: "ease-in-out", snap: "cubic-bezier(.7,0,.2,1)", bounce: "cubic-bezier(.34,1.56,.64,1)" };

export interface IntroStep {
  id: string;
  /** `banner`, `left`, `right`, `grid` (the grid's picture), `games` (the games themselves) or `<banner|left|right>:<layer id>`. */
  target: string;
  effect: IntroEffect;
  /** Seconds after the page opens. */
  start: number;
  /** Seconds. */
  duration: number;
  ease: IntroEase;
  /** How far a slide travels, in % of the screen width. */
  distance: number;
}

export const INTRO_MAX_STEPS = 40;
export const newIntroStep = (target: string, over: Partial<IntroStep> = {}): IntroStep =>
  ({ id: `s${Math.random().toString(36).slice(2, 7)}`, target, effect: "fade", start: 0, duration: .8, ease: "smooth", distance: 12, ...over });

const clamp = (value: unknown, min: number, max: number, fallback: number) => typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
/** What is saved or sent by an AI, read with suspicion: unknown effects become `fade`, times and distances are brought into range. */
export function readIntro(raw: unknown): IntroStep[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const steps = raw.slice(0, INTRO_MAX_STEPS).filter(item => item && typeof item === "object" && typeof (item as { target?: unknown }).target === "string").map((item, index) => {
    const from = item as Record<string, unknown>;
    return {
      id: typeof from.id === "string" && from.id ? from.id.slice(0, 20) : `s${index}`,
      target: (from.target as string).slice(0, 60),
      effect: INTRO_EFFECTS.includes(from.effect as IntroEffect) ? from.effect as IntroEffect : "fade",
      start: clamp(from.start, 0, 20, 0), duration: clamp(from.duration, .1, 10, .8),
      ease: INTRO_EASES.includes(from.ease as IntroEase) ? from.ease as IntroEase : "smooth",
      distance: clamp(from.distance, 0, 60, 12),
    } satisfies IntroStep;
  });
  return steps.length ? steps : undefined;
}

const find = (root: ParentNode, target: string, games?: Element | null): HTMLElement | null => {
  if (target === "games") return (games as HTMLElement | null) ?? null;
  if (target === "grid") return root.querySelector<HTMLElement>(".ga-mosaic-frame .ga-mosaic-grid");
  if (target.includes(":")) return root.querySelector<HTMLElement>(`[data-intro="${CSS.escape(target)}"]`);
  return root.querySelector<HTMLElement>(`.ga-mosaic-frame .ga-mp[data-part="${CSS.escape(target)}"]`);
};

const fromFrame = (step: IntroStep): Keyframe => {
  const d = `${step.distance}vw`;
  switch (step.effect) {
    case "slide-left": return { opacity: 0, translate: `${d} 0` };
    case "slide-right": return { opacity: 0, translate: `-${d} 0` };
    case "slide-up": return { opacity: 0, translate: `0 ${d}` };
    case "slide-down": return { opacity: 0, translate: `0 -${d}` };
    case "zoom-in": return { opacity: 0, scale: .6 };
    case "zoom-out": return { opacity: 0, scale: 1.5 };
    case "wipe": return { clipPath: "inset(0 100% 0 0)" };
    default: return { opacity: 0 };
  }
};

let running: Animation[] = [];
/** Plays the steps over the page (`root`): they start at their own times. Returns how long it lasts, in seconds. */
export function playIntro(root: ParentNode, steps: readonly IntroStep[], games?: Element | null): number {
  running.forEach(animation => animation.cancel());
  running = [];
  let end = 0;
  for (const step of steps) {
    const element = find(root, step.target, games);
    if (!element || typeof element.animate !== "function") continue;
    running.push(element.animate([fromFrame(step)], { duration: step.duration * 1000, delay: step.start * 1000, easing: EASING[step.ease], fill: "backwards" }));
    end = Math.max(end, step.start + step.duration);
  }
  return end;
}

/** The page asks to play it again (the editor's «Reproducir»). */
export const INTRO_PLAY_EVENT = "gameaccess:collection-intro";
export const replayIntro = () => window.dispatchEvent(new Event(INTRO_PLAY_EVENT));
