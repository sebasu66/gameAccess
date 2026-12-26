/**
 * What the six genre groups cannot say (co-op or competitive, VR, sim racing, MMO): features read from a game's genres, tags
 * and categories, and whether the player declared wanting or rejecting each one in their profile (ticked genres, multiplayer
 * modes and their own words). Catalog data comes in English or Spanish.
 */
import { loadAiProfile } from "./aiProfile";

export type FeatureId = "coop" | "survival" | "tactical" | "turns" | "rpg" | "rts" | "roguelike" | "simracing" | "vr" | "arcade" | "family" | "mmo" | "esports" | "free";

interface Feature { id: FeatureId; game: RegExp; words: RegExp }

const FEATURES: Feature[] = [
  { id: "coop", game: /co-?op|cooperativ/, words: /co-?op|cooperativ/ },
  { id: "survival", game: /surviv|superviv/, words: /surviv|superviv/ },
  { id: "tactical", game: /tactic|táctic/, words: /tactic|táctic/ },
  { id: "turns", game: /turn[- ]based|por turnos/, words: /turn[- ]based|por (turnos|tunos)/ },
  { id: "rpg", game: /\bc?rpg\b|^rol$/, words: /\brpg\b|\bjuegos de rol\b/ },
  { id: "rts", game: /\brts\b|real[- ]time strategy|grand strategy|\b4x\b/, words: /\brts\b|tiempo real/ },
  { id: "roguelike", game: /rogue/, words: /rogue/ },
  { id: "simracing", game: /automobile sim|sim[- ]?racing/, words: /sim[- ]?racing|simulaci[oó]n de carreras/ },
  { id: "vr", game: /^vr( only| supported)?$|virtual reality|realidad virtual|\brv\b/, words: /\bvr\b|realidad virtual/ },
  { id: "arcade", game: /^arcade$/, words: /arcade/ },
  { id: "family", game: /family friendly|education|educativ/, words: /infantil|did[aá]ctic|educativ|\bhij[oa]s?\b|\bkids?\b/ },
  { id: "mmo", game: /\bmmo|massively|multijugador masivo/, words: /\bmmo/ },
  { id: "esports", game: /e-?sports?$|\bmoba\b|^competitiv/, words: /e-?sports?|competitiv/ },
];

/** Only what a game is counts against it, not what it also has: PvP or a free price weigh when there is no single player
 * mode (Elden Ring has PvP and is still a role playing game). */
const SINGLE = /^single[- ]?player$|^singleplayer$|^un jugador$/, PVP = /pvp|^jcj/, FREE = /free to play|free-to-play|^gratuit|^gratis/;
const LEAVES: Partial<Record<FeatureId, number>> = { free: .7 };

/** How much of the distance to 100 % each wanted feature closes, and what each rejected one leaves of the affinity. */
const WANTED_CLOSES = .3, REJECTED_LEAVES = .45;

/** What the player declared about each feature: 1 wants it, -1 rejects it. A rejection wins over a wish. */
function declared(): Map<FeatureId, 1 | -1> {
  const profile = loadAiProfile();
  const wanted = new Map<FeatureId, 1 | -1>();
  const positive = profile.positive.toLowerCase(), negative = profile.negative.toLowerCase();
  const ticked: Record<string, FeatureId> = { survival: "survival", tactical: "tactical", turn_based: "turns", rpg: "rpg", real_time_strategy: "rts", roguelike: "roguelike" };
  for (const [genre, rating] of Object.entries(profile.genres)) if (ticked[genre]) wanted.set(ticked[genre], rating);
  if (profile.modes.includes("coop")) wanted.set("coop", 1);
  for (const feature of FEATURES) {
    if (feature.words.test(positive)) wanted.set(feature.id, 1);
    if (feature.words.test(negative)) wanted.set(feature.id, -1);
  }
  return wanted;
}

/**
 * The genre fit (0..100) corrected by the features of the game the player declared about, and which ones counted.
 * A racing simulator being competitive is not the competitive play the player turns down, so it is not held against it.
 */
export function adjustByFeatures(genrePercent: number, traits: string[]): { percent: number; wanted: FeatureId[]; rejected: FeatureId[] } {
  const values = traits.filter(trait => !trait.startsWith("developer:")).map(trait => trait.slice(trait.indexOf(":") + 1).toLowerCase());
  const has = new Set(FEATURES.filter(feature => values.some(value => feature.game.test(value))).map(feature => feature.id));
  if (values.some(value => /racing|carreras/.test(value)) && values.some(value => /simulat|simulaci/.test(value))) has.add("simracing");
  const solo = values.some(value => SINGLE.test(value));
  if (solo) has.delete("esports");
  if (values.some(value => value === "moba")) has.add("esports");
  if (!solo && values.some(value => PVP.test(value))) has.add("esports");
  if (!solo && values.some(value => FREE.test(value))) has.add("free");
  if (has.has("simracing")) has.delete("esports");
  const says = declared();
  if (says.get("esports") === -1) says.set("free", -1);
  const wanted = [...has].filter(id => says.get(id) === 1), rejected = [...has].filter(id => says.get(id) === -1);
  const raised = 100 - (100 - genrePercent) * (1 - WANTED_CLOSES) ** wanted.length;
  return { percent: Math.min(99, Math.round(rejected.reduce((value, id) => value * (LEAVES[id] ?? REJECTED_LEAVES), raised))), wanted, rejected };
}
