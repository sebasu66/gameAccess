// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { morphClose, morphOpen } from "./detailMorph";
import { gsap } from "./gsap";

function fixture() {
  const dialog = document.createElement("div");
  const source = document.createElement("div");
  dialog.innerHTML = '<div class="ga-game-detail"><section>Game</section></div>';
  document.body.append(dialog, source);
  vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 700));
  vi.spyOn(source, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 100, 150, 200));
  return { dialog, source, section: dialog.querySelector("section")! };
}

afterEach(() => {
  gsap.globalTimeline.resume();
  document.documentElement.classList.remove("ga-game-running");
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("game detail when motion cannot finish", () => {
  it("reveals a clipped opening even if GSAP stops advancing", async () => {
    vi.useFakeTimers();
    const { dialog, source, section } = fixture();
    const stop = morphOpen(dialog, source);
    gsap.globalTimeline.pause();
    expect(dialog.style.clipPath).toContain("inset");
    await vi.advanceTimersByTimeAsync(1500);
    expect(dialog.style.clipPath).toBe("");
    expect(section.style.opacity).toBe("");
    stop();
  });

  it("settles a stalled close and restores the source card", async () => {
    vi.useFakeTimers();
    const { dialog, source } = fixture();
    gsap.globalTimeline.pause();
    const closing = morphClose(dialog, source);
    expect(source.style.opacity).toBe("0");
    await vi.advanceTimersByTimeAsync(1000);
    await expect(closing).resolves.toBeUndefined();
    expect(source.style.opacity).toBe("");
  });

  it("does not hide a detail opened while app animations are paused", async () => {
    document.documentElement.classList.add("ga-game-running");
    const { dialog, source } = fixture();
    const stop = morphOpen(dialog, source);
    expect(dialog.style.clipPath).toBe("");
    expect(source.style.opacity).toBe("");
    await expect(morphClose(dialog, source)).resolves.toBeUndefined();
    stop();
  });
});
