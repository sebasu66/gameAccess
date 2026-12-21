import { useEffect, useRef, useReducer } from "react";
import { AI_PROFILE_EVENT, PREFERENCES_CHANGED_EVENT } from "./aiProfile";
import { useI18n } from "./i18n";
import "./components/ga/AffinityChart";
import type { GaAffinityChart } from "./components/ga/AffinityChart";
import { AXES, playerRadar, affinityOf } from "./tasteRadar";
import type { CatalogGame, SteamMetadata } from "./types";
export { affinityOf } from "./tasteRadar";

const SAMPLE = { userValues: [.8, .5, .7, .35, .6, .45], gameValues: [.9, .3, .6, .2, .5, .25], percent: 70 };

export default function TasteAffinity({ game, steam, ready = true, plain, sample }: { game?: CatalogGame; steam?: SteamMetadata | null; ready?: boolean; plain?: boolean; sample?: boolean }) {
  const { t } = useI18n();
  const chart = useRef<GaAffinityChart>(null);
  const [, refresh] = useReducer(n => n + 1, 0);
  useEffect(() => {
    const events = [AI_PROFILE_EVENT, PREFERENCES_CHANGED_EVENT, "storage"];
    events.forEach(event => window.addEventListener(event, refresh));
    return () => events.forEach(event => window.removeEventListener(event, refresh));
  }, []);
  const data = sample ? SAMPLE : game ? affinityOf({ ...game, steam }) : null;
  const profile = game ? null : playerRadar();
  useEffect(() => {
    const element = chart.current;
    if (!ready || !element) return;
    element.heading = t(game ? "tasteAffinityHeading" : "tasteAffinityYou");
    element.label = data ? t("tasteAffinityAria", { percent: data.percent }) : t("tasteBalance");
    element.percent = data?.percent ?? -1;
    element.axes = AXES.map(axis => ({ id: axis.id, label: t(axis.label), art: "/ga/generos/group-" + axis.id + ".svg" }));
    element.user = data?.userValues ?? profile?.userValues ?? [];
    element.game = data?.gameValues ?? [];
  });
  if (game && !data) return null;
  return <ga-affinity-chart ref={chart} class={plain ? "ga-profile-chart ga-compare-chart ga-icon-chart" : game ? "ga-affinity" : "ga-profile-chart"} />;
}
