// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { narrate } = vi.hoisted(() => ({ narrate: vi.fn(async () => undefined) }));
vi.mock("../narrationLog", () => ({ narrate }));

import { gsap } from "./gsap";
import { motionDebugEnabled, motionLog, resetMotionDebugForTests, sampleMotion, setMotionDebug } from "./motionDebug";

/** jsdom draws nothing: an element "has a box" only when the test says so. */
const box = (element: HTMLElement, drawn: boolean) => { element.getClientRects = () => (drawn ? [{}] : []) as unknown as DOMRectList; };

describe("diagnóstico de animaciones ([MOTION])", () => {
  beforeEach(() => { localStorage.clear(); narrate.mockClear(); resetMotionDebugForTests(); });
  afterEach(() => { setMotionDebug(false); gsap.globalTimeline.clear(); document.body.innerHTML = ""; resetMotionDebugForTests(); });

  it("está apagado hasta que se prende, y no escribe nada mientras tanto", () => {
    expect(motionDebugEnabled()).toBe(false);
    motionLog("paso");
    expect(narrate).not.toHaveBeenCalled();
  });

  it("tiene su propio interruptor y su propia etiqueta, aparte del registro general", () => {
    localStorage.setItem("gameaccess:debug_log", "true");
    motionLog("paso");
    expect(narrate).not.toHaveBeenCalled();
    setMotionDebug(true);
    narrate.mockClear();
    motionLog("pantalla · sale", { de: "games" });
    expect(narrate).toHaveBeenCalledWith(expect.stringContaining("[MOTION]"), { area: "MOTION" });
  });

  it("cuenta las animaciones que corren y separa las de la pantalla que se ve de las que no", () => {
    const seen = document.createElement("div"), hiddenScreen = document.createElement("div"), detached = document.createElement("div");
    const shown = document.createElement("section"); shown.className = "ga-screen"; shown.dataset.mode = "home";
    const other = document.createElement("section"); other.className = "ga-screen"; other.dataset.mode = "settings";
    shown.append(seen); other.append(hiddenScreen); document.body.append(shown, other);
    [seen, hiddenScreen, detached].forEach(element => box(element, element !== detached));
    gsap.to(seen, { x: 100, duration: 10 });
    gsap.to(hiddenScreen, { x: 100, duration: 10 });
    gsap.to(detached, { x: 100, duration: 10 });
    const sample = sampleMotion("home");
    expect(sample.active).toBe(3);
    expect(sample.visible).toBe(1);
    expect(sample.unseen).toBe(2);
    expect(sample.unseenBy).toEqual({ settings: 1, "fuera-de-la-pagina": 1 });
    expect(sample.started).toBe(3);
    expect(sampleMotion("home").started).toBe(0);
  });
});
