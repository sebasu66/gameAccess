/** Keeps a reference to successfully loaded navigation and library art for this app window. */
const images = new Map<string, { image: HTMLImageElement; bytes: number }>();
const pending = new Map<string, Promise<HTMLImageElement | null>>();

/**
 * The store retains every cover it shows (so a card never flashes while the grid recycles), and the store has tens of
 * thousands of games: with no limit the decoded covers (about 2 MB each at 2x) fill the webview's memory and the window
 * trembles and goes black. Only the most recent ones are kept (the oldest goes out first).
 */
const MOST_KEPT = 400;
const MAX_DECODED_BYTES = 160 * 1024 * 1024;
let decodedBytes = 0;
const estimatedBytes = (image: HTMLImageElement) => image.naturalWidth * image.naturalHeight * 4;

export function retainSessionImage(source: string, image: HTMLImageElement): void {
  if (!(image.naturalWidth > 0) || images.has(source)) return;
  const bytes = estimatedBytes(image);
  if (bytes > MAX_DECODED_BYTES) return;
  images.set(source, { image, bytes });
  decodedBytes += bytes;
  while (images.size > MOST_KEPT || decodedBytes > MAX_DECODED_BYTES) {
    const oldest = images.keys().next().value;
    if (oldest === undefined) break;
    forgetSessionImage(oldest);
  }
}

export function hasSessionImage(source: string): boolean {
  const kept = images.get(source);
  if (!kept) return false;
  const current = kept.image.getAttribute?.("src");
  if (current != null && current !== source) { forgetSessionImage(source); return false; }
  return true;
}

export function forgetSessionImage(source: string): void {
  const image = images.get(source);
  if (image) decodedBytes = Math.max(0, decodedBytes - image.bytes);
  images.delete(source);
}

/** One in-flight load per URL; browsers can paint the very same URL in any number of elements. */
export function loadSessionImage(source: string): Promise<HTMLImageElement | null> {
  const kept = images.get(source);
  if (kept && hasSessionImage(source)) {
    images.delete(source);
    images.set(source, kept);
    return Promise.resolve(kept.image);
  }
  const underway = pending.get(source);
  if (underway) return underway;
  if (!source || typeof Image === "undefined") return Promise.resolve(null);

  const task = new Promise<HTMLImageElement | null>(resolve => {
    const image = new Image();
    let settled = false;
    let decoding = false;
    const finish = (loaded: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      image.removeEventListener("load", decode);
      image.removeEventListener("error", fail);
      const result = loaded && image.naturalWidth > 0 ? image : null;
      if (result) retainSessionImage(source, result);
      resolve(result);
    };
    const fail = () => finish(false);
    const decode = () => {
      if (decoding) return;
      decoding = true;
      if (typeof image.decode === "function") void image.decode().then(() => finish(true), () => finish(image.complete));
      else finish(true);
    };
    const timeout = setTimeout(() => { fail(); image.removeAttribute("src"); }, 12000);
    image.addEventListener("load", decode, { once: true });
    image.addEventListener("error", fail, { once: true });
    image.src = source;
    if (typeof image.decode === "function" || (image.complete && image.naturalWidth)) decode();
  });
  pending.set(source, task);
  void task.then(() => pending.delete(source));
  return task;
}
