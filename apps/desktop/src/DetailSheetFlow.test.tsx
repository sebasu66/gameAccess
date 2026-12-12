// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { FeaturePanel } from "./LibraryDetailPanel";
import { demoCatalog } from "./devDemo/uiDemo";

vi.mock("./usePluginReady", () => ({ usePluginReady: () => false }));
vi.mock("./navigation/navigationSelection", () => ({ navigationShellEnabled: () => true }));
vi.mock("./useSelectedGameDetails", () => ({ useSelectedGameDetails: () => ({ details: null, loading: false }) }));
vi.mock("./motion/magnetic", () => ({ useMagneticButtons: () => {} }));
vi.mock("./components/ga/FrameShape", () => ({
  TabShape: () => null,
  PanelMoulding: ({ onDrawn }: { onDrawn?: () => void }) => onDrawn
    ? <button onClick={onDrawn}>Finish drawing</button>
    : null,
}));
vi.mock("./CooptimusDetails", () => ({
  default: () => null,
  loadCooptimusDetails: async () => ({ state: "ready", online_players_max: 4 }),
  CoopFacts: () => <p>4 jugadores</p>,
}));
vi.mock("./catalogCache", async importOriginal => {
  const actual = await importOriginal<typeof import("./catalogCache")>();
  const { demoCatalog } = await import("./devDemo/uiDemo");
  // A neighbour of the same genre: the related tab ranks what the catalog returns by what it shares.
  return { ...actual, queryCatalogCache: async () => ({ total: 1, items: [{ ...demoCatalog[1], genres: demoCatalog[0].genres }] }) };
});

it("keeps the sidebar optional, routes co-op and related games to tabs, with no AI panel", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onOpenGame = vi.fn();
  const findButton = (text: RegExp) => [...host.querySelectorAll("button")].find(button => text.test(button.textContent ?? ""));
  try {
    await act(async () => root.render(<FeaturePanel game={demoCatalog[0]} showcaseMode={false}
      actions={[]} focusZone="grid" actionIndex={0} actionRefs={{ current: [] }}
      onPreference={vi.fn()} setFocusZone={vi.fn()} setActionIndex={vi.fn()} onAction={vi.fn()} onOpenGame={onOpenGame} />));
    const sheet = host.querySelector<HTMLElement>(".ga-game-detail.is-sheet")!;
    vi.spyOn(sheet, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 700));
    const pointerMove = new MouseEvent("pointermove", { bubbles: true, clientX: 900, clientY: 140 });
    Object.defineProperty(pointerMove, "pointerType", { value: "mouse" });
    act(() => { sheet.dispatchEvent(pointerMove); });
    expect(Number(sheet.style.getPropertyValue("--ga-detail-pointer-x"))).toBeCloseTo(0.4);
    expect(Number(sheet.style.getPropertyValue("--ga-detail-pointer-y"))).toBeCloseTo(-0.3);
    expect(host.querySelector(".ga-sheet-extras")).toBeNull();
    expect(host.querySelector("[role=tabpanel] .ga-sheet-cols")).toBeTruthy();
    expect(host.querySelector("[role=tabpanel] .ga-sheet-rows")?.textContent).toContain(String(demoCatalog[0].app_id));
    expect(host.querySelector(".ga-sheet-lower")?.hasAttribute("data-drawing")).toBe(true);
    expect(findButton(/^Co-Optimus$/i)).toBeUndefined();
    await act(async () => findButton(/^Finish drawing$/)!.click());
    expect(host.querySelector(".ga-sheet-lower")?.hasAttribute("data-drawing")).toBe(false);
    await act(async () => findButton(/^Co-Optimus$/i)!.click());
    expect(host.querySelector("[role=tabpanel]")?.textContent).toContain("4 jugadores");
    await act(async () => findButton(/Relacionados|Related games/i)!.click());
    await act(async () => host.querySelector<HTMLButtonElement>(".ga-sheet-tabs .ga-ai-pick")!.click());
    expect(onOpenGame).toHaveBeenCalled();
    expect(findButton(/Consultar IA|Ask AI/i)).toBeUndefined();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
