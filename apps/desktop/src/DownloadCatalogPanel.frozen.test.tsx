import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { resetAppScreen } from "./appScreen";
import type { LibraryGame } from "./catalog/DigitalProcessManager";

const GB = 1024 ** 3;
let entry: Partial<LibraryGame> | undefined;
vi.mock("./libraryScan", async original => ({ ...(await original<typeof import("./libraryScan")>()), useLibraryEntry: () => entry, useLibraryFlag: () => undefined }));

import DownloadCatalogPanel from "./DownloadCatalogPanel";
import type { SteamDownloadStatus } from "./native";
import type { CatalogGame } from "./types";

const game: CatalogGame = { id: 1, slug: "portal-2", name: "Portal 2", app_id: 620, credit_cost_per_hour: 0, copies_total: 1, copies_available: 1 };
const installed: SteamDownloadStatus = { app_id: 620, state: "installed", progress: 100, bytes_downloaded: null, bytes_total: null, installed: true };
const render = () => renderToStaticMarkup(<DownloadCatalogPanel games={[game]} downloads={{ 620: installed }} selectedIndex={0}
  gridRef={createRef<HTMLDivElement>()} pinnedAppIds={new Set()} onSelect={() => undefined} />);

describe("a frozen game in the grid", () => {
  beforeEach(() => resetAppScreen("games"));
  // The store grid shows nothing of the player's library on a card (Seba, 2026-12-02): sizes and compression live on the library's cards.
  it("shows no compression icon or size on a store card", () => {
    entry = { app_id: 620, name: "Portal 2", state: "ready", frozen: "deep", frozen_bytes: 9 * GB, original_bytes: 15 * GB, size_bytes: 15 * GB, issues: [] };
    const markup = render();
    expect(markup).not.toContain("ga-card-frozen");
    expect(markup).not.toContain("9.0 GB");
  });

  it("shows nothing for a game that is not frozen", () => {
    entry = { app_id: 620, name: "Portal 2", state: "ready", size_bytes: 15 * GB, issues: [] };
    expect(render()).not.toContain("ga-card-frozen");
  });
});
