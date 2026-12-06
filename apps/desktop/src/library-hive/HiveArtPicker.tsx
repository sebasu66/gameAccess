import { useEffect, useState } from "react";
import GaFloat from "../components/ga/FloatPanel";
import { GaButton } from "../components/ga/Buttons";
import { GaPropGroup, GaPropSelect, GaPropThumbs } from "../components/ga/Props";
import { gameCardKey, getGameCard, setGameCard, useGameCards, withArt } from "../gameCard";
import { useI18n } from "../i18n";
import { gridDemo, gridKindList, useGridState, type GridArt, type GridKind } from "../steamGridArt";
import type { CatalogGame } from "../types";
import { setHiveGameArt, useHiveGameArt, type HiveArt } from "./hive";

/**
 * What one game shows in its hexagon of the hive (Seba, 2026-12-06): opened by clicking the hexagon while the pencil is on.
 * The player picks between the Steam logo and the Steam cover (or follows the whole view's setting), or looks for a logo or an
 * icon in SteamGridDB, which becomes the picture of that hexagon (the "hex" picture of the game's card, gameCard.ts).
 */
function GridKindPicker({ game, kind, current, onPick }: { game: CatalogGame; kind: GridKind; current?: string; onPick: (url: string) => void }) {
  const { t } = useI18n();
  const grid = useGridState();
  const connected = grid.connected || gridDemo();
  const appId = game.app_id ?? null;
  const [list, setList] = useState<GridArt[] | "failed" | null>(null);
  useEffect(() => {
    if (!connected || !appId) return;
    let live = true;
    setList(null);
    gridKindList(appId, kind).then(items => { if (live) setList(items); }, () => { if (live) setList("failed"); });
    return () => { live = false; };
  }, [connected, appId, kind]);
  const body = () => {
    if (!appId) return <p className="ga-hint">{t("artGridNoSteam")}</p>;
    if (!connected) return <p className="ga-hint">{t("artGridNoKey")}</p>;
    if (list === "failed") return <p className="ga-status is-error" role="alert">{t("artGridFailed")}</p>;
    if (!list) return <p className="ga-status" role="status">{t("artGridLoading")}</p>;
    if (!list.length) return <p className="ga-hint">{t("artGridEmpty")}</p>;
    return <GaPropThumbs items={list.map((item, index) => ({ id: item.url, name: t("artGridUse", { n: index + 1, width: item.width, height: item.height }), url: item.thumb }))} value={current} onPick={onPick} />;
  };
  return <GaPropGroup title={t(kind === "logo" ? "hivePickGridLogos" : "hivePickGridIcons")}>{body()}</GaPropGroup>;
}

export default function HiveArtPicker({ game, onClose }: { game: CatalogGame; onClose: () => void }) {
  const { t } = useI18n();
  const key = gameCardKey(game);
  const mode = useHiveGameArt()[key] ?? null;
  const own = useGameCards()[key]?.hex;
  const choose = (next: HiveArt | null) => { setHiveGameArt(key, next); if (own) setGameCard(game, withArt(getGameCard(game), "hex", undefined)); };
  const pick = (url: string) => setGameCard(game, withArt(getGameCard(game), "hex", url, "whole"));
  const options = [{ value: "default", label: t("hivePickDefault") }, { value: "logo", label: t("hiveArtLogo") }, { value: "cover", label: t("hiveArtCover") }] as const;
  return <GaFloat id="hive-art" variant="inspector" title={game.name} lead={t("hivePickLead")} onClose={onClose}
    foot={own ? <GaButton onClick={() => setGameCard(game, withArt(getGameCard(game), "hex", undefined))}>{t("hivePickClear")}</GaButton> : undefined}>
    <GaPropGroup title={t("hivePickShows")}>
      <GaPropSelect label={t("hivePickShows")} value={own ? "default" : mode ?? "default"} options={options} onChange={value => choose(value === "default" ? null : value)} />
    </GaPropGroup>
    <GridKindPicker game={game} kind="logo" current={own} onPick={pick} />
    <GridKindPicker game={game} kind="icon" current={own} onPick={pick} />
  </GaFloat>;
}
