// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { answer } from "./bridge";
import { registerTools } from "./tools";
import { discoverTools } from "./discoverTools";
import { askPlayer } from "./confirm";
import { getMcpSuggestions, localizeSuggestions } from "../mcpSuggestions";

const UPCOMING = 99;
vi.mock("../libraryScan", () => ({ scanLibrary: vi.fn(), libraryScanState: () => ({ summary: {}, games: [] }) }));
vi.mock("../catalogCache", async importActual => ({
  ...await importActual<typeof import("../catalogCache")>(),
  queryCatalogCache: async ({ app_ids = [], released_only }: { app_ids?: number[]; released_only?: boolean }) => ({
    items: app_ids.filter(id => !released_only || id !== UPCOMING).map(app_id => ({ id: app_id + 100, app_id, name: String(app_id) })),
  }),
}));
vi.mock("./confirm", async importActual => ({ ...await importActual<typeof import("./confirm")>(), askPlayer: vi.fn(async () => undefined) }));
vi.mock("../navigation/navigationSelection", async importActual => ({
  ...await importActual<typeof import("../navigation/navigationSelection")>(), selectNavigationSection: vi.fn(),
}));
vi.mock("../appScreen", async importActual => ({ ...await importActual<typeof import("../appScreen")>(), setAppScreen: vi.fn() }));

const call = (name: string, data = {}) => answer({ id: 1, method: "tools/call", params: { name, arguments: data } }, false) as Promise<{ isError?: boolean; structuredContent?: Record<string, unknown> }>;
const suggestion = (app_id: number, verdict: string) => ({ app_id, verdict, critics: "90%", matches: [], screenshots: [], article: { reception: verdict, scores: [1, 2, 3, 4].map(n => ({ source: `S${n}`, score: "8/10" })) } });
const picks = (locale: string) => localizeSuggestions(getMcpSuggestions("suggest")!, locale).picks;

beforeAll(() => registerTools(discoverTools));

describe("suggestions by language", () => {
  it("keeps one report with a version per language and shows the app's", async () => {
    await call("suggest_games", { language: "es", games: [suggestion(10, "Hola")] });
    expect((await call("suggest_games", { language: "en", games: [suggestion(10, "Hello")] })).structuredContent?.added).toBe(1);
    expect((await call("suggest_games", { language: "en", games: [suggestion(10, "Again")] })).isError).toBe(true);
    expect(picks("es")).toHaveLength(1);
    expect(picks("es")[0].why).toBe("Hola");
    expect(picks("en")[0].why).toBe("Hello");
    expect(picks("es")[0].report?.article?.scores).toHaveLength(3);
  });

  it("leaves out what is not released yet", async () => {
    const result = await call("suggest_games", { language: "es", games: [suggestion(UPCOMING, "x"), suggestion(11, "y")] });
    expect(result.structuredContent?.left_out).toEqual([{ app_id: UPCOMING, name: "99", reason: "not_released" }]);
    expect((await call("show_games", { games: [{ app_id: UPCOMING, why: "x" }] })).isError).toBe(true);
  });

  it("adds a language to the same search and replaces a different one", async () => {
    await call("show_games", { language: "es", reply: "Mirá", games: [{ app_id: 20, why: "autos" }] });
    await call("show_games", { language: "en", reply: "Look", games: [{ app_id: 20, why: "cars" }] });
    const search = getMcpSuggestions("search")!;
    expect(localizeSuggestions(search, "es")).toMatchObject({ reply: "Mirá", picks: [{ why: "autos" }] });
    expect(localizeSuggestions(search, "en")).toMatchObject({ reply: "Look", picks: [{ why: "cars" }] });
    await call("show_games", { language: "es", games: [{ app_id: 21, why: "otro" }] });
    expect(localizeSuggestions(getMcpSuggestions("search")!, "en").picks).toMatchObject([{ why: "otro" }]);
  });

  it("deletes a language, then reports, asking the player", async () => {
    await call("remove_suggestions", { app_ids: [10], language: "en" });
    expect(picks("en").find(pick => pick.game.app_id === 10)?.why).toBe("Hola");
    vi.mocked(askPlayer).mockRejectedValueOnce(new Error("no"));
    expect((await call("remove_suggestions", { all: true })).isError).toBe(true);
    expect(picks("es")).toHaveLength(2);
    expect((await call("remove_suggestions", { all: true })).structuredContent?.kept_in_total).toBe(0);
    expect(askPlayer).toHaveBeenCalledTimes(3);
    expect((await call("remove_suggestions", {})).isError).toBe(true);
  });
});
