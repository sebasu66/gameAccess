// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FeaturePanel } from "./LibraryDetailPanel";
import {
  extractDetailModes,
  parseAgeRating,
  parseEsEnAvailability,
  sanitizeDetailRichHtml,
  summarizeCooptimus,
} from "./detailStageData";
import { setDetailViewMode } from "./detailViewMode";
import { demoCatalog } from "./devDemo/uiDemo";
import type { CatalogGame, GameDetails } from "./types";

const mockedDetails: { current: GameDetails | null } = { current: null };

vi.mock("./usePluginReady", () => ({ usePluginReady: () => false }));
vi.mock("./navigation/navigationSelection", () => ({ navigationShellEnabled: () => true }));
vi.mock("./useSelectedGameDetails", () => ({
  useSelectedGameDetails: () => ({ details: mockedDetails.current, loading: false, refreshingSteam: false, refreshSteam: vi.fn() }),
}));
vi.mock("./motion/magnetic", () => ({ useMagneticButtons: () => {} }));
vi.mock("./useSteamTrailer", () => ({ useSteamTrailer: () => {} }));
vi.mock("./CooptimusDetails", () => ({
  default: () => null,
  loadCooptimusDetails: async () => ({
    app_id: demoCatalog[0].app_id,
    state: "ready",
    local_players_max: 2,
    online_players_max: 4,
    coop_campaign: true,
    shared_split_screen: true,
    source_url: "https://www.co-optimus.com/game/1234",
  }),
  CoopFacts: () => <p>Co-Optimus</p>,
}));
vi.mock("./DetailSheet", async importOriginal => {
  const actual = await importOriginal<typeof import("./DetailSheet")>();
  return {
    ...actual,
    steamGameLogo: async () => ({ src: "https://cdn.example/logo.png", aspect: 2.5 }),
    useSimilarGames: () => [],
  };
});

afterEach(() => {
  setDetailViewMode("sheet");
  mockedDetails.current = null;
  vi.unstubAllGlobals();
});

describe("detailStageData helpers", () => {
  it("parses Spanish/English availability without fabricating missing languages", () => {
    expect(parseEsEnAvailability(undefined)).toBeNull();
    expect(parseEsEnAvailability("")).toBeNull();
    expect(parseEsEnAvailability("French, German")).toBeNull();
    expect(parseEsEnAvailability("English<strong>*</strong>, Spanish - Spain, French<br>*languages with full audio")).toEqual({
      es: true,
      en: true,
      esAudio: false,
      enAudio: true,
      rawList: ["English", "Spanish - Spain", "French"],
    });
  });

  it("parses age rating only when genuinely present and non-zero", () => {
    expect(parseAgeRating(null)).toBeNull();
    expect(parseAgeRating(undefined)).toBeNull();
    expect(parseAgeRating(0)).toBeNull();
    expect(parseAgeRating("0")).toBeNull();
    expect(parseAgeRating(16)).toBe("16+");
    expect(parseAgeRating("18")).toBe("18+");
    expect(parseAgeRating("PEGI 12")).toBe("PEGI 12");
  });

  it("extracts available play modes including single player, local/online multiplayer, PvP, and co-op", () => {
    const game = {
      ...demoCatalog[0],
      single_player: true,
      pvp: true,
      online_coop: true,
      local_coop: true,
      categories: ["Single-player", "Online PvP", "Shared/Split Screen PvP", "Online Co-op", "Shared/Split Screen Co-op"],
    } as CatalogGame;
    const keys = extractDetailModes(game, null).map(item => item.key);
    expect(keys).toContain("single_player");
    expect(keys).toContain("local_coop");
    expect(keys).toContain("online_coop");
    expect(keys).toContain("local_multiplayer");
    expect(keys).toContain("online_multiplayer");
    expect(keys).toContain("pvp");
  });

  it("sanitizes rich HTML while wrapping wide tables for horizontal scroll", () => {
    const html = sanitizeDetailRichHtml(
      "<p>Intro</p><table><thead><tr><th>Edition</th><th>Bonus</th></tr></thead><tbody><tr><td>Base</td><td>Map</td></tr></tbody></table><script>alert(1)</script>",
      true,
    );
    expect(html).not.toContain("<script");
    expect(html).toContain('class="ga-stage-table-wrap"');
    expect(html).toContain("<table>");
    expect(html).toContain("<th>Edition</th>");
  });

  it("summarizes Co-Optimus data only when ready and non-empty", () => {
    expect(summarizeCooptimus(null)).toBeNull();
    expect(summarizeCooptimus({ app_id: 1, state: "missing" })).toBeNull();
    expect(summarizeCooptimus({ app_id: 1, state: "ready", local_players_max: 2, coop_campaign: true })).toEqual({
      players: [{ key: "local", max: 2 }],
      features: ["campaign"],
      sourceUrl: undefined,
      stale: false,
    });
  });
});

describe("DetailStage view and non-breaking switch", () => {
  it("renders the new stage view with mouldings, right-anchored logo, edge review score, ES/EN, age, Co-Optimus, separate genres/modes, expandable description with wide tables, and toggles back to classic sheet", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });

    const baseGame: CatalogGame = {
      ...demoCatalog[0],
      genres: ["Action", "RPG"],
      single_player: true,
      pvp: true,
      steam_review_score: 92,
      steam_review_count: 14500,
      required_age: 16,
    };

    mockedDetails.current = {
      ...baseGame,
      metadata_state: "ready",
      steam: {
        app_id: baseGame.app_id ?? 1,
        short_description: "Una aventura táctica.",
        about_the_game: "<p>Historia completa.</p><table><tr><th>Modo</th><th>Jugadores</th></tr><tr><td>Campaña</td><td>1-4</td></tr></table>",
        supported_languages: "English<strong>*</strong>, Spanish - Spain",
        required_age: 16,
        genres: ["Action", "RPG"],
        categories: ["Single-player", "Online PvP", "Online Co-op"],
      },
    };

    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const onPreference = vi.fn();

    try {
      // Starts in classic sheet mode by default (preserving existing view).
      await act(async () => root.render(
        <FeaturePanel
          game={baseGame}
          showcaseMode={false}
          actions={[{ kind: "play", label: "Jugar", icon: null, disabled: false }]}
          focusZone="grid"
          actionIndex={0}
          actionRefs={{ current: [] }}
          onPreference={onPreference}
          setFocusZone={vi.fn()}
          setActionIndex={vi.fn()}
          onAction={vi.fn()}
        />,
      ));
      expect(host.querySelector(".ga-game-detail.is-sheet")).toBeTruthy();

      // Switch to new DetailStage view via toolbar button.
      const toStage = host.querySelector<HTMLButtonElement>('button[aria-label*="nueva vista"], button[aria-label*="new detail"]')!;
      expect(toStage).toBeTruthy();
      await act(async () => toStage.click());

      expect(host.querySelector(".ga-stage-detail")).toBeTruthy();
      expect(host.querySelectorAll(".ga-stage-moulding").length).toBe(2);
      expect(host.querySelector(".ga-stage-logo-title img")?.getAttribute("src")).toBe("https://cdn.example/logo.png");
      expect(host.querySelector(".ga-stage-edge-score")?.textContent).toContain("92%");
      expect(host.querySelector(".ga-stage-meta-badges")?.textContent).toContain("ES / EN");
      expect(host.querySelector(".ga-stage-meta-badges")?.textContent).toContain("16+");
      expect(host.querySelector(".ga-stage-card.is-coop")).toBeTruthy();
      expect(host.querySelector(".ga-stage-group.is-genres")).toBeTruthy();
      expect(host.querySelector(".ga-stage-group.is-modes")).toBeTruthy();
      expect(host.querySelector(".ga-stage-votes .ga-answer-like")).toBeTruthy();
      expect(host.querySelector(".ga-stage-votes .ga-answer-dislike")).toBeTruthy();

      // Doble dial video bar (show & loop buttons) are present.
      expect(host.querySelector(".ga-stage-media-bar .ga-juke-controls")).toBeTruthy();

      // Expand description: shows rich HTML with wrapped table and compacts Co-Optimus.
      const descToggle = host.querySelector<HTMLButtonElement>(".ga-stage-card.is-desc .ga-stage-card-head")!;
      await act(async () => descToggle.click());
      expect(host.querySelector(".ga-stage-card.is-desc")?.getAttribute("data-expanded")).toBe("true");
      expect(host.querySelector(".ga-stage-card.is-coop")?.getAttribute("data-compacted")).toBe("true");
      expect(host.querySelector(".ga-stage-table-wrap table")).toBeTruthy();

      // Switch back to classic sheet view.
      const toClassic = host.querySelector<HTMLButtonElement>(".ga-stage-view-switch")!;
      await act(async () => toClassic.click());
      expect(host.querySelector(".ga-game-detail.is-sheet")).toBeTruthy();
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });
});
