// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { answer } from "./bridge";
import { registerTools } from "./tools";
import { magazineTools } from "./magazineTools";
import { discoverTools } from "./discoverTools";
import { chooseMagazineGame, getMcpSuggestions, showMcpSuggestions } from "../mcpSuggestions";
import { parseFolio, type Signal } from "./folio";

vi.mock("../libraryScan", () => ({
  scanLibrary: vi.fn(),
  libraryScanState: () => ({ summary: {}, games: [
    { app_id: 10, name: "Ten", installed: true, plays: 3 },
    { app_id: 11, name: "Eleven", installed: false },
    { app_id: 12, name: "Twelve", installed: true },
  ] }),
}));
vi.mock("../catalogCache", async importActual => ({
  ...await importActual<typeof import("../catalogCache")>(),
  queryCatalogCache: async ({ app_ids }: { app_ids: number[] }) => ({ items: app_ids.map(app_id => ({ id: app_id + 100, app_id, name: String(app_id) })) }),
}));
vi.mock("../navigation/navigationSelection", async importActual => ({
  ...await importActual<typeof import("../navigation/navigationSelection")>(), selectNavigationSection: vi.fn(),
}));
vi.mock("../appScreen", async importActual => ({ ...await importActual<typeof import("../appScreen")>(), setAppScreen: vi.fn() }));

const page = { layout: "free", title: "A", body: "B", asideTitle: "C", aside: "D" };
const args = { app_id: 10, evidence: ["steam:11"], pages: [page, { ...page, layout: "modular" }] };
const call = (name: string, data = {}) => answer({ id: 1, method: "tools/call", params: { name, arguments: data } }, false) as Promise<{ isError?: boolean; structuredContent?: Record<string, unknown> }>;

describe("Library magazine", () => {
  it("uses measured Steam time even for uninstalled titles, gates the write on choice and updates only on request", async () => {
    localStorage.setItem("gameaccess:preferences", JSON.stringify({ 112: -1, 130: 1 }));
    localStorage.setItem("gameaccess:taste-names", JSON.stringify({ 112: "Twelve", 130: "Thirty" }));
    localStorage.setItem("gameaccess:steam-playtime", JSON.stringify({ 11: { minutes: 120 } }));
    registerTools([...discoverTools, ...magazineTools]);
    const taste = (await call("player_taste")).structuredContent;
    expect(taste?.evidence).toEqual(expect.arrayContaining([
      { key: "steam:11", kind: "steam", name: "Eleven", value: 2 },
      { key: "starts:10", kind: "starts", name: "Ten", value: 3 },
      { key: "disliked:112", kind: "disliked", name: "Twelve" },
      { key: "liked:130", kind: "liked", name: "Thirty" },
    ]));
    const list = await call("magazine_shortlist", { games: [10,11,12,13].map(app_id => ({ app_id, why: "reason" })) });
    expect(list.structuredContent?.shown).toEqual([10,11]);
    expect((await call("magazine_publish", args)).isError).toBe(true);
    chooseMagazineGame(13);
    expect((await call("magazine_selection")).structuredContent?.app_id).toBeNull();
    chooseMagazineGame(10);
    expect((await call("magazine_selection")).structuredContent?.app_id).toBe(10);
    expect((await call("magazine_publish", { ...args, app_id: 11 })).isError).toBe(true);
    expect((await call("magazine_publish", args)).structuredContent?.pages).toBe(2);
    expect((await call("magazine_publish", args)).isError).toBe(true);
    const update = { ...args, replace: true, pages: [{ ...page, layout: "modular", title: "Updated" }] };
    const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw Error("quota"); });
    expect((await call("magazine_publish", update)).isError).toBe(true);
    storage.mockRestore();
    expect(getMcpSuggestions("suggest")?.picks[0].report?.folio?.pages).toHaveLength(2);
    expect((await call("magazine_publish", update)).structuredContent?.pages).toBe(1);
    expect(JSON.parse(localStorage.getItem("gameaccess:mcp-suggestions")!).entries[0].report.folio.pages[0].title).toBe("Updated");
    showMcpSuggestions("search", { picks: [], reply: "" });
    expect((await call("magazine_publish", update)).isError).toBe(true);
  });
  it("refuses unrelated evidence, invalid layouts and unsupported art", () => {
    const signal: Signal = { key: "steam:11", kind: "steam", name: "Eleven", value: 2 };
    expect(() => parseFolio(args, [])).toThrow();
    for (const invalid of [{ layout: "html" }, { images: [{ src: "https://cdn.steamstatic.com.evil.invalid/1.jpg" }] }, { images: [{ src: "file:///test" }] }, { body: " " }]) {
      expect(() => parseFolio({ ...args, pages: [{ ...page, ...invalid }] }, [signal])).toThrow();
    }
    const image = { src: "https://shared.akamai.steamstatic.com/a.jpg", x: 80 };
    expect(parseFolio({ ...args, pages: [{ ...page, images: [image] }] }, [signal]).pages[0].images[0].x).toBe(80);
  });
});
