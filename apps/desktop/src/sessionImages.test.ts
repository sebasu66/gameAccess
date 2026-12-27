import { afterEach, expect, it, vi } from "vitest";
import { forgetSessionImage, loadSessionImage } from "./sessionImages";

afterEach(() => vi.unstubAllGlobals());

it("shares the pending load and returns the same retained image later", async () => {
  const src = "/shared-test.webp";
  let finish!: () => void;
  let count = 0;
  class MockImage extends EventTarget {
    src = "";
    naturalWidth = 200;
    naturalHeight = 100;
    constructor() { super(); count++; }
    decode() { return new Promise<void>(resolve => { finish = resolve; }); }
  }
  vi.stubGlobal("Image", MockImage);
  const first = loadSessionImage(src);
  expect(loadSessionImage(src)).toBe(first);
  finish();
  const image = await first;
  expect(image).toBeInstanceOf(MockImage);
  expect(await loadSessionImage(src)).toBe(image);
  expect(count).toBe(1);
  forgetSessionImage(src);
});

it("does not keep a failed load in the cache", async () => {
  const src = "/retry-test.webp";
  let count = 0;
  class MockImage extends EventTarget {
    src = "";
    complete = true;
    naturalWidth = 0;
    naturalHeight = 0;
    constructor() { super(); count++; }
    decode() {
      if (count === 1) return Promise.reject(new Error("missing"));
      this.naturalWidth = 100;
      this.naturalHeight = 100;
      return Promise.resolve();
    }
  }
  vi.stubGlobal("Image", MockImage);
  expect(await loadSessionImage(src)).toBeNull();
  expect(await loadSessionImage(src)).toBeInstanceOf(MockImage);
  expect(count).toBe(2);
  forgetSessionImage(src);
});
