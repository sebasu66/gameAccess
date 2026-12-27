import { getInstallationId, readActivationSession } from "./activation";
import { DownloadQueueClient } from "./catalog/downloadQueueClient";
import { getApiBaseUrl } from "./settings";
import { downloadSessionToken } from "./trial";

/**
 * Tells the server this installation is open, every two minutes, and whether it is downloading (apps/api/app/panel.py).
 * The server works out the plan (BASE, trial or PLUS) from the session; nothing about the player or their games is sent.
 */
const EVERY_MS = 120_000;
const FIRST_MS = 20_000;

async function downloading(): Promise<boolean> {
  try { return (await new DownloadQueueClient().state()).running > 0; } catch { return false; }
}

async function report(): Promise<void> {
  try {
    const [base, activation, installation] = await Promise.all([getApiBaseUrl(), readActivationSession(), getInstallationId()]);
    const token = activation || downloadSessionToken();
    if (!base || !token || !installation) return;
    await fetch(`${base}/presence`, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "X-GameAccess-Installation": installation },
      body: JSON.stringify({ downloading: await downloading() }),
    });
  } catch { /* Without a server there is nothing to count; the next one tries again. */ }
}

export function startPresence(): void {
  window.setTimeout(() => void report(), FIRST_MS);
  window.setInterval(() => void report(), EVERY_MS);
}
