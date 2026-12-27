import { localizeDeep } from "../launcherText";
import type { RaceOrder } from "./sourceRace";
import { invoke } from "@tauri-apps/api/core";
import { translate } from "../i18n";

/**
 * Talks to the launcher's Download Manager (game_download_manager/queue_service.py), the single owner of the
 * download queue: which downloads run, wait, pause or resume, how much each plan asks of the server. The app only sends orders and
 * shows the state it returns; it keeps no queue rules of its own.
 */

/** BASE, the free PLUS trial or paid PLUS. */
export type PlanTier = "base" | "trial" | "plus";

export interface QueueJob {
  appId: number;
  name: string;
  /** What the player sees: queued, paused, preparing, downloading, ..., completed, error, cancelled, interrupted. */
  phase: string;
  /** waiting | active | paused | cancelling | done */
  state: string;
  /** Position in the queue (0 = next to start), -1 when not waiting. */
  position: number;
  error: string;
  /** The worker's own status (progress, bytes, speed, statusText, route). */
  status: Record<string, unknown>;
  route: string;
}

export interface QueueState {
  tier: PlanTier | null;
  limit: number;
  running: number;
  jobs: QueueJob[];
}

export interface EnqueueOrder { headers?: Record<string, string>;
  appId: number;
  name: string;
  source: string;
  delivery?: string;
  autoInstalled?: boolean;
  keepArchive?: boolean;
  /** The download as its source names it, and where it came from: kept with the install. */
  sourceTitle?: string;
  sourceProvider?: string;
  /** The torrents that race for this download (catalog/sourceRace.ts); absent: no race. */
  race?: RaceOrder;
}

/** The Download Manager refused an order; the message is meant for the player. */
export class QueueRefused extends Error {}

type Relay = (path: string, body: unknown) => Promise<{ status: number; data: unknown }>;

/** Rust relays every request to the local Download Manager (no cross-origin request; the session token stays native). */
const nativeRelay: Relay = (path, body) => invoke("download_queue_request", { path, body: body === undefined ? null : body });

export class DownloadQueueClient {
  constructor(private readonly relay: Relay = nativeRelay) {}

  private async request(path: string, body?: unknown): Promise<QueueState> {
    const { status, data } = await this.relay(path, body);
    const answer = localizeDeep((data ?? {}) as QueueState & { error?: string });
    if (status === 409) throw new QueueRefused(answer.error || translate("txDownloadRefused"));
    if (status < 200 || status >= 300) throw new Error(answer.error || `Download Manager: ${status}`);
    return answer;
  }

  state(): Promise<QueueState> { return this.request("/state"); }
  configure(tier: PlanTier | null, chunkSession: string | null): Promise<QueueState> {
    return this.request("/config", { tier, chunkSession });
  }
  enqueue(order: EnqueueOrder): Promise<QueueState> { return this.request("/jobs", order); }
  /** The activation ended: every pending download pauses and nothing starts until a plan is configured again. */
  suspend(): Promise<QueueState> { return this.request("/suspend", {}); }
  pause(appId: number): Promise<QueueState> { return this.request(`/jobs/${appId}/pause`, {}); }
  resume(appId: number): Promise<QueueState> { return this.request(`/jobs/${appId}/resume`, {}); }
  cancel(appId: number): Promise<QueueState> { return this.request(`/jobs/${appId}/cancel`, {}); }
  remove(appId: number): Promise<QueueState> { return this.request(`/jobs/${appId}/remove`, {}); }
  move(appId: number, delta: -1 | 1): Promise<QueueState> { return this.request(`/jobs/${appId}/move`, { delta }); }
  /** Go on with a stopped download from the step it reached (refused when there is nothing to go on with). */
  /** `directOnly`: the normal download (the torrent with this PC's client), without the server's help. */
  retry(appId: number, directOnly = false): Promise<QueueState> { return this.request(`/jobs/${appId}/retry`, directOnly ? { directOnly } : {}); }
  /** The player says which file starts the game: a stopped download ends as completed with it remembered for Play (refused outside the game's folder). */
  accept(appId: number, executable: string): Promise<QueueState> { return this.request(`/jobs/${appId}/accept`, { executable }); }
}
