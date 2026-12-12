import { useEffect, useMemo, useRef } from "react";
import { loadAiProfile } from "./aiProfile";
import { useI18n, type TranslationKey } from "./i18n";
import "./components/ga/AffinityChart";
import type { GaAffinityChart } from "./components/ga/AffinityChart";
import { playedAsLikes } from "./steamPlaytime";
import { gameTraits, loadTraits, type Ratings } from "./tasteProfile";
import type { CatalogGame, SteamMetadata } from "./types";

/**
 * How well a game fits the player (Seba, 2026-12-06): a radar of six kinds of game — the game's own profile against the player's
 * taste — and the compatibility between them. The taste comes from what the player already told us (their thumbs and the genres
 * of their profile); with none of that there is nothing to compare and the piece is not shown.
 */
/** One symbol per axis: the genre pictures of public/ga/generos, named by the genre concept (genreConcepts.json). */
const AXES = [
  { id: "action", label: "tasteAxisAction", match: /action|accion/, art: "action" },
  { id: "adventure", label: "tasteAxisAdventure", match: /adventure|aventura/, art: "adventure" },
  { id: "rpg", label: "tasteAxisRpg", match: /\brpg\b|role.?playing|de rol/, art: "rpg" },
  { id: "strategy", label: "tasteAxisStrategy", match: /strateg|estrateg/, art: "strategy" },
  { id: "multi", label: "tasteAxisMulti", match: /multi.?player|multijugador|co.?op|cooperativ|online/, art: "massively_multiplayer" },
  { id: "world", label: "tasteAxisWorld", match: /open.?world|mundo abierto|sandbox/, art: "open_world" },
] as { id: string; label: TranslationKey; match: RegExp; art: string }[];

const readRatings = (): Ratings => { try { return JSON.parse(localStorage.getItem("gameaccess:preferences") || "{}") as Ratings; } catch { return {}; } };
const plain = (value: string) => value.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");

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
    return main && axis.match.test(main) ? 1 : own.some(trait => axis.match.test(trait)) ? SECONDARY : 0;
  };
  const share = (side: Entry[], axis: (typeof AXES)[number]) => {
    const total = side.reduce((sum, entry) => sum + entry.weight, 0);
    return total ? side.reduce((sum, entry) => sum + entry.weight * touch(entry.traits, axis), 0) / total : 0;
  };
  return AXES.map(axis => share(likes, axis) - share(dislikes, axis));
}

/** The radar's two shapes and the percentage; null when the player has told us nothing to compare with or the game fits no axis. */
export function affinityOf(game: CatalogGame & { steam?: SteamMetadata | null }) {
  const ratings = readRatings();
  const leanings = axisLeanings(ratings, loadTraits());
  const declared = Object.entries(loadAiProfile().genres);
  if (!leanings.some(value => value !== 0) && !declared.length) return null;
  const own = gameTraits(game).map(plain);
  const gameValues = AXES.map(axis => own.some(trait => axis.match.test(trait)) ? 1 : .12);
  const userValues = AXES.map((axis, index) => {
    const weight = leanings[index] * SHARPNESS + declared.reduce((sum, [name, rating]) => axis.match.test(plain(name)) ? sum + rating * DECLARED : sum, 0);
    return Math.min(1, Math.max(.06, .5 + .5 * Math.tanh(weight)));
  });
  const shared = gameValues.map((value, index) => value === 1 ? userValues[index] : null).filter((value): value is number => value !== null);
  if (!shared.length) return null;
  return { gameValues, userValues, percent: Math.round(shared.reduce((sum, value) => sum + value, 0) / shared.length * 100) };
}

export default function TasteAffinity({ game, steam, ready = true }: { game: CatalogGame; steam?: SteamMetadata | null; ready?: boolean }) {
  const { t } = useI18n();
  const chart = useRef<GaAffinityChart>(null);
  const data = useMemo(() => affinityOf({ ...game, steam }), [game, steam]);
  const axes = useMemo(() => AXES.map(axis => ({ id: axis.id, label: t(axis.label), art: `/ga/generos/${axis.art}.png` })), [t]);
  useEffect(() => {
    const element = chart.current;
    if (!ready || !element || !data) return;
    element.heading = t("tasteAffinityHeading");
    element.label = t("tasteAffinityAria", { percent: data.percent });
    element.percent = data.percent;
    element.axes = axes;
    element.user = data.userValues;
    element.game = data.gameValues;
  }, [ready, data, axes, t]);
  if (!data) return null;
  return <ga-affinity-chart ref={chart} class="ga-affinity" />;
}
