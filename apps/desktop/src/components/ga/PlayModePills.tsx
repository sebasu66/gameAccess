import type { ReactNode } from "react";
import { Globe, Monitor, Network, User, Users } from "lucide-react";
import { useI18n } from "../../i18n";
import type { LibraryFeatureKey } from "../../libraryCapabilities";

export default function PlayModePills({ has, lead, compact }: {
  has: (key: LibraryFeatureKey, expressions: string[]) => boolean;
  lead?: ReactNode;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const modes = [
    { key: "single_player", label: t("modeSingle"), Icon: User, visible: has("single_player", ["un jugador", "single-player", "single player"]) },
    { key: "local_coop", label: t("modeCoopLocal"), Icon: Monitor, visible: has("local_coop", ["cooperativo local", "local co-op", "cooperativo de pantalla", "shared/split screen co-op"]) },
    { key: "coop_lan", label: t("modeCoopLan"), Icon: Network, visible: has("coop_lan", ["lan co-op", "cooperativo lan"]) },
    { key: "online_coop", label: t("modeCoopOnline"), Icon: Users, visible: has("online_coop", ["cooperativo en linea", "online co-op"]) },
    { key: "local_multiplayer", label: t("modeMultiLocal"), Icon: Monitor, visible: has("local_multiplayer", ["jcj de pantalla", "shared/split screen pvp"]) },
    { key: "multiplayer_lan", label: t("modeMultiLan"), Icon: Network, visible: has("multiplayer_lan", ["lan pvp"]) },
    { key: "online_multiplayer", label: t("modeMultiOnline"), Icon: Users, visible: has("online_multiplayer", []) },
    { key: "mmo", label: "MMO", Icon: Globe, visible: has("mmo", ["multijugador masivo", "mmo", "massively multiplayer"]) },
  ];
  // General Steam flags are useful when the source has no local/online subtype.
  if (!modes.some(mode => mode.key.includes("coop") && mode.visible) && has("coop", ["cooperativo", "co-op"])) modes.push({ key: "coop", label: t("modeCoop"), Icon: Users, visible: true });
  if (!modes.some(mode => mode.key.includes("multiplayer") && mode.visible) && has("multiplayer", ["multijugador", "multi-player"])) modes.push({ key: "multiplayer", label: t("modeMulti"), Icon: Users, visible: true });
  const visible = modes.filter(mode => mode.visible);
  if (!lead && !visible.length) return null;
  return <div className="ga-detail-modes" data-compact={compact || undefined}>{lead}{visible.map(({ key, label, Icon }) => <span key={key}><Icon aria-hidden="true" />{label}</span>)}</div>;
}
