import { GaSearchField } from "../components/ga/SearchField";
import { useEffect, useMemo, useState } from "react";
import GaSheet from "../components/ga/Sheet";
import { type ArtSlot, ART_SLOTS } from "../gameCard";
import { useI18n, type TranslationKey } from "../i18n";
import { useLibraryScan } from "../libraryScan";
import { gridDemo, gridList, useGridState, type GridArt } from "../steamGridArt";
import "../game-images.css";

const SHAPES: ReadonlyArray<ArtSlot> = ART_SLOTS;
const MAX_GAMES = 60;

/**
 * SteamGridDB inside the collection editor (Seba, 2026-12-05): pick a game and a shape (cover, wide, banner, square), see the community's
 * pictures for it and use one anywhere a picture goes (an element, a background, a cover of this collection). The picture is kept as its
 * web address, like the pictures of a game's card. Needs the player's SteamGridDB key (Settings › Appearance), as the game card does.
 */
export default function SteamGridDialog({ game, onPick, onClose }: {
  /** El juego con el que abre; sin él, el primero de la biblioteca. */
  game?: { appId: number; name: string };
  onPick: (url: string) => void; onClose: () => void;
}) {
  const { t } = useI18n();
  const grid = useGridState();
  const connected = grid.connected || gridDemo();
  const { games } = useLibraryScan();
  const named = useMemo(() => games.filter(game => game.app_id != null).sort((a, b) => a.name.localeCompare(b.name)), [games]);
  const [query, setQuery] = useState(game?.name ?? "");
  const [appId, setAppId] = useState<number | null>(game?.appId ?? null);
  const [slot, setSlot] = useState<ArtSlot>("banner");
  const [list, setList] = useState<{ key: string; items: GridArt[] } | "failed" | null>(null);
  const found = useMemo(() => named.filter(game => game.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, MAX_GAMES), [named, query]);
  const chosen = appId ?? found[0]?.app_id ?? null;
  useEffect(() => {
    if (!connected || chosen == null) { setList(null); return; }
    let live = true;
    setList(null);
    gridList(chosen, slot).then(items => { if (live) setList({ key: `${chosen}:${slot}`, items }); }, () => { if (live) setList("failed"); });
    return () => { live = false; };
  }, [connected, chosen, slot]);

  const body = () => {
    if (!connected) return <p className="ga-hint">{t("artGridNoKey")}</p>;
    if (chosen == null) return <p className="ga-hint">{t("colGridPickNoGame")}</p>;
    if (list === "failed") return <p className="ga-status is-error" role="alert">{t("artGridFailed")}</p>;
    if (!list || list.key !== `${chosen}:${slot}`) return <p className="ga-status" role="status">{t("artGridLoading")}</p>;
    if (!list.items.length) return <p className="ga-hint">{t("artGridEmpty")}</p>;
    return <div className="ga-game-images-gallery" data-slot={slot}>
      {list.items.map((item, index) => <button key={item.url} type="button" className="ga-pick" aria-label={t("artGridUse", { n: index + 1, width: item.width, height: item.height })}
        title={`${item.width} × ${item.height}`} onClick={() => onPick(item.url)}>
        <span className="ga-game-images-frame"><img src={item.thumb} alt="" loading="lazy" draggable={false} /></span>
      </button>)}
    </div>;
  };

  return <GaSheet title={t("colGridPickTitle")} lead={t("colGridPickLead")} onClose={onClose}>
    <div className="ga-stack">
      {gridDemo() ? <p className="ga-hint">{t("artGridDemo")}</p> : null}
      <div className="ga-path-control"><span>{t("colGridPickSearch")}</span>
        <GaSearchField compact value={query} onChange={text => { setQuery(text); setAppId(null); }} hint={t("colGridPickSearch")} /></div>
      <label className="ga-path-control"><span>{t("colCoversGame")}</span>
        <select value={chosen ?? ""} onChange={event => setAppId(Number(event.target.value))}>
          {game && chosen === game.appId && !found.some(item => item.app_id === game.appId) ? <option value={game.appId}>{game.name}</option> : null}
          {found.map(game => <option key={game.app_id} value={game.app_id ?? ""}>{game.name}</option>)}
        </select></label>
      <label className="ga-path-control"><span>{t("colGridPickShape")}</span>
        <select value={slot} onChange={event => setSlot(event.target.value as ArtSlot)}>
          {SHAPES.map(value => <option key={value} value={value}>{t(`artSlot${value[0].toUpperCase()}${value.slice(1)}` as TranslationKey)}</option>)}
        </select></label>
      {body()}
    </div>
  </GaSheet>;
}
