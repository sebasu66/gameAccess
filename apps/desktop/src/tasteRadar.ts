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
/** What a thumb up weighs in the profile; a thumb down is a full 1. The hours of the game are added apart. */
const THUMB_UP = .6;
/** Weight of a genre the player declared in their profile, as before. */
const DECLARED = .6;
/** What each of the groups a game's genres belong to weighs, by the order the genres come in: first, second, third... Genres
 * that belong to no group ("indie", "early access") take no place. */
const RANKS = [1, .6, .4, .25];
/** What a group reached only through a tag or a category weighs: the game has the trait, it is not what the game is. */
const FEATURE = .25;
/** Where the game shape sits on an axis the game does not touch: a little off the centre, so the shape stays visible. */
const ABSENT = .12;

/** How much a game is of each group (0 when it is not). */
function axisWeights(own: string[]): number[] {
  const ranked: number[] = [];
  for (const trait of own) {
    if (!trait.startsWith("genre:")) continue;
    AXES.forEach((axis, index) => { if (matches(axis, trait) && !ranked.includes(index)) ranked.push(index); });
  }
  return AXES.map((axis, index) => {
    const place = ranked.indexOf(index);
    if (place >= 0) return RANKS[Math.min(place, RANKS.length - 1)];
    return own.some(trait => matches(axis, trait)) ? FEATURE : 0;
  });
}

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
    if (own?.length && (value === 1 || value === -1)) (value === 1 ? likes : dislikes).push({ traits: own.map(plain), weight: value === 1 ? THUMB_UP : 1 });
  }
  for (const played of playedAsLikes(ratings)) likes.push({ traits: played.traits.map(plain), weight: played.weight });
  const share = (side: Entry[], axis: number) => {
    const total = side.reduce((sum, entry) => sum + entry.weight, 0);
    return total ? side.reduce((sum, entry) => sum + entry.weight * axisWeights(entry.traits)[axis], 0) / total : 0;
  };
  return AXES.map((_, axis) => share(likes, axis) - share(dislikes, axis));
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
  const marks = AXES.map(() => ({ positive: 0, negative: 0 }));
  for (const [id, rating] of Object.entries(ratings)) {
    if (rating !== 1 && rating !== -1) continue;
    const own = (traits[Number(id)] ?? []).map(plain);
    AXES.forEach((axis, i) => {
      if (own.some(value => matches(axis, value))) marks[i][rating === 1 ? "positive" : "negative"]++;
    });
  }
  return { userValues, known, marks };
}

export function affinityOf(game: CatalogGame & { steam?: SteamMetadata | null }) {
  return affinityOfTraits(gameTraits(game));
}

/** Afinidad de género: how the game's mix of the six groups sits against the player's profile. Only the genres count, as a
 * drawing (the game's shape over the player's); the game's own marks and hours do not move it, and no number is computed. */
export function affinityOfTraits(traits: string[]) {
  const { userValues, known, marks } = playerRadar();
  if (!known.some(Boolean)) return null;
  const weights = axisWeights(traits.map(plain));
  if (!weights.some(Boolean)) return null;
  const gameValues = weights.map(weight => weight || ABSENT);
  return { gameValues, userValues, known, marks };
}

