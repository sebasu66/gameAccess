import { describe, expect, it, vi } from "vitest";
import { RECENT_WINDOWS, widenUntilEnough, type Slide } from "./spotlightSlides";
import type { CatalogGame } from "./types";

const game = (id: number) => ({ id, app_id: id, name: String(id) }) as CatalogGame;
const art = async (games: CatalogGame[]): Promise<Slide[]> => games.map(item => ({ game: item, url: `art-${item.id}` }));

describe("catalog banner: new games", () => {
  it("looks at the last two weeks first and stops as soon as there are enough games", async () => {
    const find = vi.fn(async () => [1, 2, 3, 4, 5, 6].map(game));
    const slides = await widenUntilEnough(find, art);
    expect(find).toHaveBeenCalledTimes(1);
    expect(find).toHaveBeenCalledWith(RECENT_WINDOWS[0]);
    expect(slides.map(slide => slide.game.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("widens the window when there are too few, without repeating a game", async () => {
    const found: Record<number, number[]> = { 14: [1, 2], 30: [1, 2, 3], 60: [1, 2, 3, 4, 5, 6] };
    const find = vi.fn(async (days: number) => (found[days] ?? []).map(game));
    const slides = await widenUntilEnough(find, art);
    expect(find.mock.calls.map(call => call[0])).toEqual([14, 30, 60]);
    expect(slides.map(slide => slide.game.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("leaves out a game with no usable image, and gives up after the widest window", async () => {
    const find = vi.fn(async () => [1, 2].map(game));
    const slides = await widenUntilEnough(find, async games => (await art(games)).filter(slide => slide.game.id !== 1));
    expect(find).toHaveBeenCalledTimes(RECENT_WINDOWS.length);
    expect(slides.map(slide => slide.game.id)).toEqual([2]);
  });
});
