import { useEffect, useRef, useReducer } from "react";
import { AI_PROFILE_EVENT, PREFERENCES_CHANGED_EVENT } from "./aiProfile";
import { useI18n } from "./i18n";
import "./components/ga/AffinityChart";
import type { GaAffinityChart } from "./components/ga/AffinityChart";
import { AXES, playerRadar, affinityOf, affinityOfTraits } from "./tasteRadar";
import type { CatalogGame, SteamMetadata } from "./types";
export { affinityOf } from "./tasteRadar";

/** Made-up shapes for the example report (the player may have no profile yet). */
const SAMPLE = { userValues: [.8, .5, .7, .35, .6, .45], gameValues: [.9, .3, .6, .2, .5, .25], known: AXES.map(() => true), marks: [] as never[] };
/** Made-up profile for the empty taste profile screen: a player who leans to thinking and exploring, with a few marks. */
const SAMPLE_PROFILE = { userValues: [.86, .62, .74, .28, .4, .55], gameValues: [] as number[], known: AXES.map(() => true),
  marks: [{ positive: 3, negative: 0 }, { positive: 2, negative: 1 }, { positive: 2, negative: 0 }, { positive: 0, negative: 2 }, { positive: 1, negative: 1 }, { positive: 1, negative: 0 }] };

export default function TasteAffinity({ game, steam, ready = true, traits, sample, sampleProfile, plain }: { game?: CatalogGame; steam?: SteamMetadata | null; ready?: boolean;
  /** Without its own box: the profile's circular radar with each group's icon, the game's shape over the player's (the report slides). */
  plain?: boolean;
  /** A rated game compared inside the profile: its traits, drawn as the profile radar with the game over it. */
  traits?: string[];
  /** The radar of the example report: a game's shape over a player's, both made up. */
  sample?: boolean;
  /** The player's radar made up: the example of the empty taste profile. */
  sampleProfile?: boolean }) {
  const { t } = useI18n();
  const chart = useRef<GaAffinityChart>(null);
  const [, refresh] = useReducer(n => n + 1, 0);
  useEffect(() => {
    const events = [AI_PROFILE_EVENT, PREFERENCES_CHANGED_EVENT, "storage"];
    events.forEach(event => window.addEventListener(event, refresh));
    return () => events.forEach(event => window.removeEventListener(event, refresh));
  }, []);
  const data = sample ? SAMPLE : traits ? affinityOfTraits(traits) : game ? affinityOf({ ...game, steam }) : null;
  const profile = data ? null : sampleProfile ? SAMPLE_PROFILE : playerRadar();
  useEffect(() => {
    const element = chart.current;
    if (!ready || !element) return;
    element.noData = sample ? "" : t("tasteNoDataShort");
    element.heading = t(game || sample ? "tasteAffinityHeading" : "tasteAffinityYou");
    element.label = data ? t(game || sample ? "tasteAffinityHeading" : "tasteAffinityYou") : t("tasteBalance");
    element.axes = AXES.map((axis, i) => ({ ...(data ?? profile)?.marks[i], known: (data ?? profile)?.known[i], id: axis.id, label: t(axis.label), art: "/ga/generos/group-" + axis.id + ".svg" }));
    element.user = data?.userValues ?? profile?.userValues ?? [];
    element.game = data?.gameValues ?? [];
  });
  if (game && !data) return null;
  return <ga-affinity-chart ref={chart} class={plain ? "ga-profile-chart ga-compare-chart ga-icon-chart" : game || sample ? "ga-affinity" : traits ? "ga-profile-chart ga-compare-chart" : "ga-profile-chart"} />;
}
