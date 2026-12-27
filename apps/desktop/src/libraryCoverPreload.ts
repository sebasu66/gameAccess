import { currentCoverTier, type CoverTier } from "./coverSize";
import { debugLog, debugTrace } from "./debugLog";
import { portraitCandidates, rememberArtwork, rememberedArtwork } from "./gameArtwork";
import { isPortraitArtwork } from "./libraryArtwork";
import { cachedLibraryCover, resolveLibraryCover } from "./libraryCoverResolver";
import { forgetSessionImage, hasSessionImage, loadSessionImage } from "./sessionImages";
import type { CatalogGame } from "./types";

/**
 * The covers of the player's own library are loaded once at start and kept for the session (Seba, 2026-12-17):
 * the grid then shows them without asking Steam or downloading again. The images are Steam's own files and the web
 * view's HTTP cache keeps them on disk (they are served for ten years), so no second copy is stored here.
 * Each file is also checked against what a cover of its size should weigh and measure.
 */
const PARALLEL = 24;
const START_DELAY_MS = 300;
/** Largest weight and size a cover of each size should have; beyond it a warning is logged. */
const LIMITS: Record<CoverTier, { bytes: number; width: number; height: number }> = {
  "1x": { bytes: 150 * 1024, width: 300, height: 450 },
  "2x": { bytes: 450 * 1024, width: 600, height: 900 },
};

const done = new Set<string>();
const stats = { loaded: 0, reused: 0, failed: 0, heavy: 0, oversized: 0, bytes: 0 };
let queue: Array<{ appId: number; game: CatalogGame; tier: CoverTier }> = [];
let running = 0;
let starter: number | undefined;

function weigh(url: string, tier: CoverTier, appId: number): void {
  // Some remote servers hide byte counts. Don't request a cover again just to weigh it.
  const entry = performance.getEntriesByName(url, "resource").at(-1) as PerformanceResourceTiming | undefined;
  const bytes = entry?.encodedBodySize ?? 0;
  stats.bytes += bytes;
  if (bytes > LIMITS[tier].bytes) {
    stats.heavy++;
    debugLog("COVERS", `app_id=${appId} pesa ${Math.round(bytes / 1024)} KB (esperado ≤ ${Math.round(LIMITS[tier].bytes / 1024)} KB, ${tier})`);
  }
}

async function preloadOne(appId: number, game: CatalogGame, tier: CoverTier): Promise<void> {
  // The same address the card will use first: what worked last time, the resolver's answer, then the plain candidates.
  const url = rememberedArtwork(appId, "portrait") ?? cachedLibraryCover(appId, tier) ?? await resolveLibraryCover(appId, tier).catch(() => null) ?? portraitCandidates(game, tier)[0];
  if (!url) { stats.failed++; return; }
  if (hasSessionImage(url)) { stats.reused++; return; }
  const image = await loadSessionImage(url);
  if (!image || !isPortraitArtwork(image.naturalWidth, image.naturalHeight)) {
    if (image) forgetSessionImage(url);
    stats.failed++; debugTrace("COVERS", `app_id=${appId} precarga sin vertical ${url}`); return;
  }
  weigh(url, tier, appId);
  const limit = LIMITS[tier];
  if (image.naturalWidth > limit.width || image.naturalHeight > limit.height) {
    stats.oversized++;
    debugLog("COVERS", `app_id=${appId} mide ${image.naturalWidth}x${image.naturalHeight} (esperado ≤ ${limit.width}x${limit.height}, ${tier})`);
  }
  rememberArtwork(appId, "portrait", url);
  stats.loaded++;
}

function pump(): void {
  while (running < PARALLEL && queue.length) {
    const next = queue.shift()!;
    running++;
    void preloadOne(next.appId, next.game, next.tier).catch(() => { stats.failed++; }).finally(() => {
      running--;
      if (!queue.length && !running) {
        debugLog("COVERS", `precarga: cargadas=${stats.loaded} yaEstaban=${stats.reused} fallidas=${stats.failed} pesadas=${stats.heavy} grandes=${stats.oversized} peso=${(stats.bytes / 1048576).toFixed(1)} MB`);
        Object.assign(stats, { loaded: 0, reused: 0, failed: 0, heavy: 0, oversized: 0, bytes: 0 });
      } else pump();
    });
  }
}

/** Queues the library's covers (at the size the grid uses now); the ones already kept are skipped. Call it again when the library changes. */
export function preloadLibraryCovers(games: readonly CatalogGame[]): void {
  const tier = currentCoverTier();
  for (const game of games) {
    const appId = game.app_id;
    if (!appId || done.has(`${tier}:${appId}`)) continue;
    done.add(`${tier}:${appId}`);
    queue.push({ appId, game, tier });
  }
  if (!queue.length) return;
  // Not while the app is still drawing its first screen.
  window.clearTimeout(starter);
  starter = window.setTimeout(pump, START_DELAY_MS);
}
