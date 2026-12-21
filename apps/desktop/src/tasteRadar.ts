import { genreConceptIds } from "./libraryGenres";
import { loadAiProfile } from "./aiProfile";
import { playedAsLikes } from "./steamPlaytime";
import { gameTraits, loadTraits, type Ratings } from "./tasteProfile";
import type { CatalogGame, SteamMetadata } from "./types";

export const AXES = [
  { id: "mind", label: "tasteGroupmind", genres: "strategy puzzle turn_based_strategy real_time_strategy card_and_board tactical mystery education programming".split(" ") },
  { id: "combat", label: "tasteGroupcombat", genres: "action shooter fighting hack_and_slash horror survival stealth roguelike".split(" ") },
  { id: "sport", label: "tasteGroupsport", genres: "sports racing moba".split(" ") },
  { id: "sim", label: "tasteGroupsim", genres: "simulation sandbox accounting".split(" ") },
  { id: "skill", label: "tasteGroupskill", genres: "casual arcade platformer music".split(" ") },
  { id: "quest", label: "tasteGroupquest", genres: "rpg adventure open_world visual_novel point_and_click metroidvania massively_multiplayer".split(" ") },
] as const;

function matches(axis: typeof AXES[number], trait: string) {
  return axis.genres.includes(trait.replace(/^genre:/, ""));
}

const readRatings = (): Ratings => { try { return JSON.parse(localStorage.getItem("gameaccess:preferences") || "{}") as Ratings; } catch { return {}; } };
function plain(trait: string) {
  const [kind, value] = trait.split(":");
  if (value && !["genre", "tag", "category"].includes(kind)) return "";
  const id = genreConceptIds([value ?? kind])[0] ?? "";
  return (kind === "genre" ? "genre:" : "") + id;
}

/** How strongly the player's own marks must lean before an axis moves far from neutral (the share gap is multiplied by this). */
const SHARPNESS = 2;
/** Weight of a genre the player declared in their profile, as before. */
const DECLARED = .6;
/** What a trait that is not the main genre weighs against the main genre (1). */
const SECONDARY = .35;

/**
 * How much the player leans to each axis, from what they marked: the share of the games they liked that touch the axis minus
 * the share of the games they disliked that touch it (-1..1). A proportion, not a cliff: a genre in 4 of 10 liked games still
 * counts, and a single disliked game cannot cancel ten liked ones.
 */
function axisLeanings(ratings: Ratings, traits: Record<number, string[]>): number[] {
  // Each game counts with a weight: a thumb is 1; a game played for hours and never rated counts as a liked one in proportion
  // to its hours (steamPlaytime.ts), because the library and the time spent say what the player likes as much as a thumb.
  type Entry = { traits: string[]; weight: number };
  const likes: Entry[] = [], dislikes: Entry[] = [];
  for (const [id, value] of Object.entries(ratings)) {
    const own = traits[Number(id)];
    if (own?.length && (value === 1 || value === -1)) (value === 1 ? likes : dislikes).push({ traits: own.map(plain), weight: 1 });
  }
  for (const played of playedAsLikes(ratings)) likes.push({ traits: played.traits.map(plain), weight: played.weight });
  // A game touches an axis whole through its main genre (the first one), and only in part through any other trait.
  const touch = (own: string[], axis: (typeof AXES)[number]) => {
    const main = own.find(trait => trait.startsWith("genre:"));
    return main && matches(axis, main) ? 1 : own.some(trait => matches(axis, trait)) ? SECONDARY : 0;
  };
  const share = (side: Entry[], axis: (typeof AXES)[number]) => {
    const total = side.reduce((sum, entry) => sum + entry.weight, 0);
    return total ? side.reduce((sum, entry) => sum + entry.weight * touch(entry.traits, axis), 0) / total : 0;
  };
  return AXES.map(axis => share(likes, axis) - share(dislikes, axis));
}

export function playerRadar() {
  const ratings = readRatings();
  const traits = loadTraits();
  const leanings = axisLeanings(ratings, traits);
  const declared = Object.entries(loadAiProfile().genres);
  const evidence = new Set([
    ...Object.keys(ratings).flatMap(id => traits[Number(id)] ?? []),
    ...playedAsLikes(ratings).flatMap(game => game.traits),
    ...declared.map(([name]) => name),
  ].map(plain));
  const known = AXES.map(axis => [...evidence].some(id => matches(axis, id)));
  const userValues = AXES.map((axis, index) => {
    const weight = leanings[index] * SHARPNESS + declared.reduce((sum, [name, rating]) => matches(axis, plain(name)) ? sum + rating * DECLARED : sum, 0);
    return Math.min(1, Math.max(.06, .5 + .5 * Math.tanh(weight)));
  });
  return { userValues, known };
}

export function affinityOf(game: CatalogGame & { steam?: SteamMetadata | null }) {
  const { userValues, known } = playerRadar();
  if (!known.some(Boolean)) return null;
  const own = gameTraits(game).map(plain);
  const gameValues = AXES.map(axis => own.some(trait => matches(axis, trait)) ? 1 : .12);
  const shared = gameValues.map((value, index) => value === 1 ? userValues[index] : null).filter((value): value is number => value !== null);
  if (!shared.length) return null;
  return { gameValues, userValues, percent: Math.round(shared.reduce((sum, value) => sum + value, 0) / shared.length * 100) };
}

