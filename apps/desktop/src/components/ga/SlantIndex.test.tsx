// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { GaSlantIndex } from "./SlantIndex";
import { restoreSlant, setSlantArt, snapshotSlant } from "./slantArt";

vi.mock("../../centralDialog/openingSettled", () => ({ useOpeningSettled: () => false }));
vi.mock("../../motion/drawLines", () => ({ useDrawLines: () => undefined }));

it("decodes the common artwork once and keeps each of its five placements", async () => {
  const before = snapshotSlant();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let finish!: () => void;
  let imageCount = 0;
  class Picture extends EventTarget {
    naturalWidth = 800;
    naturalHeight = 400;
    src = "";
    constructor() { super(); imageCount++; }
    decode() { return new Promise<void>(resolve => { finish = resolve; }); }
  }
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("Image", Picture);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200);
  const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
  const items = Array.from({ length: 5 }, (_, index) => ({ id: String(index), title: String(index), text: "", icon: null, content: null }));
  const artKey = "shared-art-test";
  const src = "data:image/webp;base64,shared";
  for (const item of items) setSlantArt(`${artKey}:${item.id}`, { src, dx: Number(item.id) * 5 }, false);
  try {
    await act(async () => root.render(<StrictMode><GaSlantIndex artKey={artKey} items={items} open={null} onOpen={() => {}} intro={null} /></StrictMode>));
    const cover = host.querySelector<HTMLElement>(".ga-slant")!;
    expect(cover.dataset.sharedArt).toBe("true");
    expect(cover.style.getPropertyValue("--ga-slant-shared-src")).toBe("");
    expect(host.querySelectorAll(".ga-slant-pic-shared:not([data-fitted])")).toHaveLength(5);
    expect(host.querySelectorAll("img.ga-slant-pic")).toHaveLength(0);
    expect(imageCount).toBe(1);

    await act(async () => finish());
    expect(cover.style.getPropertyValue("--ga-slant-shared-src")).toContain(src);
    expect(host.querySelectorAll(".ga-slant-pic-shared[data-fitted]")).toHaveLength(5);
    expect(Array.from(host.querySelectorAll<HTMLElement>(".ga-slant-item"), tile => tile.style.getPropertyValue("--ga-slant-art-dx"))).toEqual(["0cqw", "5cqw", "10cqw", "15cqw", "20cqw"]);
  } finally {
    await act(async () => root.unmount());
    restoreSlant(before);
    width.mockRestore();
    height.mockRestore();
    vi.unstubAllGlobals();
    host.remove();
  }
});
