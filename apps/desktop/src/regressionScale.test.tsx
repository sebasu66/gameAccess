import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, beforeEach } from "vitest";
import { resetAppScreen } from "./appScreen";

import LibraryRoom from "./LibraryRoom";
import type { CatalogGame } from "./types";

import app from "./App.tsx?raw";
import room from "./LibraryRoom.tsx?raw";

const games: CatalogGame[] = Array.from({ length: 60 }, (_, index) => ({
  id: index + 1,
  slug: `game-${index + 1}`,
  name: `Game ${index + 1}`,
  app_id: 10_000 + index,
  credit_cost_per_hour: 0,
  copies_total: 1,
  copies_available: 1,
}));

describe("desktop regression scale guard", () => {
  beforeEach(() => resetAppScreen("games"));
  it("renders a bounded initial batch, a spacer for the rest, and the full result count", () => {
    const markup = renderToStaticMarkup(
      <LibraryRoom games={games} downloads={{}} busy={false} onPlay={() => undefined} onDownload={() => undefined} />,
    );
    // The first paint is a preview: the remaining rows are reserved by the
    // spacer instead of being mounted, and the true total stays visible.
    expect((markup.match(/library-room-card(?:\s|\")/g) ?? []).length).toBe(16);
    expect(markup).toContain(">60</small>");
    expect(markup).toMatch(/padding-bottom:\s*\d+px/);
  });

  it("does not restore the old startup detail preload or 24-game installation cutoff", () => {
    expect(app).not.toContain("slice(0, 24)");
    expect(app).not.toContain("slice(0,24)");
    expect(app).not.toContain("games.slice(0, 8)");
    expect(room).not.toContain("games.slice(0, 8)");
  });
});
