import { Children, createRef, isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetAppScreen } from "./appScreen";

import LibraryRoom from "./LibraryRoom";
import { CatalogPanel } from "./LibraryRoomParts";
import type { SteamDownloadStatus } from "./native";
import type { CatalogGame } from "./types";

const game: CatalogGame = {
  id: 10,
  slug: "test-game",
  name: "Test Game",
  app_id: 10,
  credit_cost_per_hour: 0,
  copies_total: 1,
  copies_available: 1,
};

const installed: SteamDownloadStatus = {
  app_id: 10,
  state: "installed",
  progress: 100,
  bytes_downloaded: 1,
  bytes_total: 1,
  installed: true,
};

const downloading: SteamDownloadStatus = {
  app_id: 10,
  state: "downloading",
  progress: 50,
  bytes_downloaded: 1,
  bytes_total: 2,
  installed: false,
};

const frozen: SteamDownloadStatus = {
  app_id: 10,
  state: "frozen",
  progress: 100,
  bytes_downloaded: null,
  bytes_total: null,
  installed: false,
};

function render(downloads: Record<number, SteamDownloadStatus>, copiesAvailable = 1, searchValue = "") {
  return renderToStaticMarkup(
    <LibraryRoom
      searchValue={searchValue}
      games={[{ ...game, copies_available: copiesAvailable }]}
      downloads={downloads}
      busy={false}
      onPlay={() => undefined}
      onDownload={() => undefined}
    />,
  );
}

describe("LibraryRoom grid presentation", () => {
  beforeEach(() => resetAppScreen("games"));

  it("keeps game names accessible without rendering a title below each cover", () => {
    const markup = render({});
    expect(markup).toContain('aria-label="Seleccionado: Test Game"');
    expect(markup).not.toContain("Elegí un juego");
    expect(markup).not.toContain("<strong>Test Game</strong>");
  });

  it("keeps file readiness independent from the available-copy count", () => {
    expect(render({ 10: installed }, 1, "Test")).toContain("ga-card-installed");
    const withoutLicense = render({ 10: installed }, 0, "Test");
    expect(withoutLicense).toContain("ga-card-installed");
    expect(withoutLicense).not.toContain("ga-card-installed no-license");
  });

  it("keeps the player's own installed games in the catalog without a search", () => {
    const markup = render({ 10: installed });
    expect(markup).toContain('aria-label="Seleccionado: Test Game');
    expect(markup).toContain("ga-card-installed");
  });

  it("does not mark a legacy frozen game as ready or playable", () => {
    const markup = render({ 10: frozen });
    expect(markup).not.toContain("ga-card-installed");
    expect(markup).not.toContain("Jugar");
  });

  it("shows no installed corner marker for downloading or missing games", () => {
    expect(render({ 10: downloading })).not.toContain("ga-card-installed");
    expect(render({})).not.toContain("ga-card-installed");
  });

  it("changes the selected game only through the click handler, not mouse hover", () => {
    const selections: number[] = [];
    const panel = CatalogPanel({
      games: [game],
      downloads: {},
      selectedIndex: 0,
      gridRef: createRef<HTMLDivElement>(),
      onSelect: (index) => selections.push(index),
    });
    const panelChildren = Children.toArray(panel.props.children);
    const grid = panelChildren[1];
    if (!isValidElement(grid)) throw new Error("Catalog grid was not rendered");
    const cards = Children.toArray((grid.props as { children?: ReactNode }).children);
    const card = cards[0];
    if (!isValidElement(card)) throw new Error("Catalog card was not rendered");
    const props = (card as ReactElement<{ onMouseEnter?: () => void; onClick?: () => void }>).props;

    expect(props.onMouseEnter).toBeUndefined();
    props.onClick?.();
    expect(selections).toEqual([0]);
  });
});

describe("LibraryRoom under another screen", () => {
  afterEach(() => resetAppScreen("games"));

  it.each(["home", "kids", "settings", "downloads"] as const)("draws nothing of the games while %s is on top", screen => {
    resetAppScreen(screen);
    expect(render({}, 1, "Test")).toBe("");
  });
});
