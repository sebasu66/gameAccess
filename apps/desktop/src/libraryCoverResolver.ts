import { invoke } from "@tauri-apps/api/core";
import { resourceGuard } from "./ResourceGuard";
import type { CoverTier } from "./coverSize";

const requests = new Map<string, Promise<string | null>>();
const memoryCache = new Map<string, string>();
const MAX_CONCURRENT = 24;
let activeCount = 0;
const waitQueue: Array<() => void> = [];

// Waiting requests are served newest first: after a fast scroll the cards on screen are the
// newest ones, and the covers of rows already scrolled past must not hold them up.
function acquireSlot(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new DOMException("aborted", "AbortError"));
  if (activeCount < MAX_CONCURRENT) {
    activeCount++;
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const entry = () => { signal?.removeEventListener("abort", onAbort); resolve(); };
    const onAbort = () => {
      const at = waitQueue.indexOf(entry);
      if (at >= 0) waitQueue.splice(at, 1);
      reject(new DOMException("aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    waitQueue.push(entry);
  });
}

function releaseSlot(): void {
  activeCount--;
  const next = waitQueue.pop();
  if (next) {
    activeCount++;
    next();
  }
}

async function runWithSlot<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  await acquireSlot(signal);
  try {
    return await task();
  } finally {
    releaseSlot();
  }
}

/** A portrait size, the hashed header or the hashed library logo. */
export type ArtworkSize = CoverTier | "wide" | "logo";

// Every resolved address lives under ONE key with a ceiling. One key per cover grew to 11.000 entries and filled the
// webview's storage, and then nothing else could be saved: a like failed halfway (Seba, 2026-12-19).
const STORE = "gameaccess:covers";
const MOST_STORED = 1200;
const LEGACY_KEY = /^gameaccess:(portrait1x|portrait|wide|logo):\d+$/;
let stored: Map<string, { url: string; savedAt: number }> | undefined;
let saving: ReturnType<typeof setTimeout> | undefined;

function covers(): Map<string, { url: string; savedAt: number }> {
  if (stored) return stored;
  stored = new Map();
  try { stored = new Map(Object.entries(JSON.parse(localStorage.getItem(STORE) || "{}"))) as typeof stored & object; } catch { /* starts empty */ }
  return stored;
}

function save(): void {
  clearTimeout(saving);
  saving = setTimeout(() => {
    const all = covers();
    for (const key of all.keys()) { if (all.size <= MOST_STORED) break; all.delete(key); }
    try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(all))); } catch { /* memory cache still works */ }
  }, 1000);
}

/** Frees what the old one-key-per-cover cache left behind. */
try { for (const key of Object.keys(localStorage)) if (LEGACY_KEY.test(key)) localStorage.removeItem(key); } catch { /* no storage here */ }

const slot = (appId: number, tier: ArtworkSize) => `${tier}:${appId}`;

/** Drops a cached path that stopped loading (Steam moved the art to a new hash), so the next card asks again. */
export function forgetLibraryCover(appId: number, tier: ArtworkSize = "2x"): void {
  memoryCache.delete(slot(appId, tier));
  if (covers().delete(slot(appId, tier))) save();
}

export function cachedLibraryCover(appId?: number | null, tier: ArtworkSize = "2x"): string | null {
  if (!appId) return null;
  const mem = memoryCache.get(slot(appId, tier));
  if (mem) return mem;
  const value = covers().get(slot(appId, tier));
  const valid = value && Date.now() - value.savedAt < 7 * 86400000 && typeof value.url === "string" && value.url.startsWith("https://shared.akamai.steamstatic.com/store_item_assets/") ? value.url : null;
  if (valid) memoryCache.set(slot(appId, tier), valid);
  return valid;
}

// Resolves the portrait capsule at the size the grid needs. Visible cards only; no catalog detail prefetch.
// `signal` drops the request while it still waits for a slot (a card that left the window before its turn).
export function resolveLibraryCover(appId: number, tier: ArtworkSize = "2x", signal?: AbortSignal): Promise<string | null> {
  const cached = cachedLibraryCover(appId, tier);
  if (cached) return Promise.resolve(cached);
  const key = slot(appId, tier);
  const existing = requests.get(key);
  if (existing) return existing;
  const request = runWithSlot(async () => {
    const releaseTask = resourceGuard.registerAsyncTask(`cover-${key}`, "artwork");
    try {
      if (!("__TAURI_INTERNALS__" in window)) return null;
      try {
        const url = await invoke<string | null>("steam_library_cover", { appId, size: tier });
        if (url) {
          memoryCache.set(key, url);
          covers().set(key, { url, savedAt: Date.now() });
          save();
        }
        return url;
      } catch { return null; }
    } finally {
      releaseTask();
    }
  }, signal);
  requests.set(key, request);
  const forget = () => { requests.delete(key); };
  void request.then(forget, forget);
  return request;
}
