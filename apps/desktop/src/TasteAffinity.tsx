import { useEffect, useMemo, useRef } from "react";
import { loadAiProfile } from "./aiProfile";
import { useI18n, type TranslationKey } from "./i18n";
import "./components/ga/AffinityChart";
import type { GaAffinityChart } from "./components/ga/AffinityChart";
import { buildTasteProfile, gameTraits, type Ratings } from "./tasteProfile";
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

/** The radar's two shapes and the percentage; null when the player has told us nothing to compare with or the game fits no axis. */
export function affinityOf(game: CatalogGame & { steam?: SteamMetadata | null }) {
  const profile = buildTasteProfile(readRatings());
  const declared = Object.entries(loadAiProfile().genres);
  if (!profile.traits.length && !declared.length) return null;
  const own = gameTraits(game).map(plain);
  const gameValues = AXES.map(axis => own.some(trait => axis.match.test(trait)) ? 1 : .12);
  const userValues = AXES.map(axis => {
    const weight = profile.traits.reduce((sum, trait) => axis.match.test(plain(trait.label)) ? sum + trait.weight : sum, 0)
      + declared.reduce((sum, [name, rating]) => axis.match.test(plain(name)) ? sum + rating * .6 : sum, 0);
    return Math.min(1, Math.max(.06, .5 + .5 * Math.tanh(weight)));
  });
  const shared = gameValues.map((value, index) => value === 1 ? userValues[index] : null).filter((value): value is number => value !== null);
  if (!shared.length) return null;
  return { gameValues, userValues, percent: Math.round(shared.reduce((sum, value) => sum + value, 0) / shared.length * 100) };
}

export default function TasteAffinity({ game, steam }: { game: CatalogGame; steam?: SteamMetadata | null }) {
  const { t } = useI18n();
  const chart = useRef<GaAffinityChart>(null);
  const data = useMemo(() => affinityOf({ ...game, steam }), [game, steam]);
  const axes = useMemo(() => AXES.map(axis => ({ id: axis.id, label: t(axis.label), art: `/ga/generos/${axis.art}.png` })), [t]);
  useEffect(() => {
    const element = chart.current;
    if (!element || !data) return;
    element.heading = t("tasteAffinityHeading");
    element.label = t("tasteAffinityAria", { percent: data.percent });
    element.percent = data.percent;
    element.axes = axes;
    element.user = data.userValues;
    element.game = data.gameValues;
  }, [data, axes, t]);
  if (!data) return null;
  return <ga-affinity-chart ref={chart} class="ga-affinity" />;
}
