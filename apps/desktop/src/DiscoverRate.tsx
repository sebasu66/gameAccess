import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useI18n } from "./i18n";
import { burnAway } from "./motion/burnAway";
import { goldRush } from "./motion/goldRush";
import { holdInterface } from "./motion/holdInterface";
import type { CatalogGame } from "./types";
import "./discover-rate.css";

/** How long the pointer rests on a card before the two thumbs show. */
const DWELL_MS = 650;

/**
 * The thumbs of the store's cards (discovery mode, Seba 2026-12-02). They show once the pointer has rested on a card.
 *
 * - **Dislike**: the card turns grey and burns away from the bottom up into ash; when it is gone the choice is saved
 *   (the list closes the gap) and the notice says the taste profile was updated.
 * - **Like**: the card shakes while it grows and turns gold with light, then a gold star pops in its middle and is
 *   stamped small on its corner (motion/goldRush.ts). The star is drawn by the card itself (DownloadCatalogPanel.tsx),
 *   as its child, so it never shows before the card does.
 *
 * Either animation lasts under two seconds and holds the interface meanwhile (motion/holdInterface.ts): no scrolling or
 * navigating away from a half-drawn card. Only transforms, opacity, one filter and one mask move.
 */
export default function DiscoverRate({ game, preference, onRate, shell, art }: { game: CatalogGame; preference?: 1 | -1; onRate: (game: CatalogGame, value: 1 | -1) => void; shell: RefObject<HTMLElement>; art: RefObject<HTMLElement> }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef(0);

  useEffect(() => {
    const host = shell.current;
    if (!host) return undefined;
    const enter = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setAsking(true), DWELL_MS); };
    const leave = () => { window.clearTimeout(timer.current); setAsking(false); };
    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointerleave", leave);
    return () => { window.clearTimeout(timer.current); host.removeEventListener("pointerenter", enter); host.removeEventListener("pointerleave", leave); };
  }, [shell]);

  const like = () => {
    const card = art.current;
    if (busy) return;
    if (preference === 1) { onRate(game, 1); return; }
    setBusy(true); setAsking(false);
    // The star appears with the like, hidden until the animation takes it from the middle of the card to its corner.
    card?.setAttribute("data-liking", "");
    onRate(game, 1);
    if (!card) { setBusy(false); return; }
    // Nothing scrolls or navigates until it is over (under two seconds), so the card is never left half drawn.
    const release = holdInterface();
    requestAnimationFrame(() => requestAnimationFrame(() => goldRush(card, () => { release(); setBusy(false); })));
  };

  const dislike = () => {
    const card = art.current, host = shell.current;
    if (busy) return;
    if (!card || !host) { onRate(game, -1); return; }
    setBusy(true); setAsking(false);
    const release = holdInterface();
    burnAway(card, host, () => { release(); setBusy(false); onRate(game, -1); });
  };

  return <>
    {asking && !busy ? <span className="ga-rate-thumbs" style={{ ["--ga-rate-art-bottom" as string]: `${(art.current?.offsetTop ?? 0) + (art.current?.offsetHeight ?? 0)}px` }}>
      <button type="button" className="ga-rate-thumb" data-on={preference === 1 || undefined} aria-label={t("discoverLike", { name: game.name })} title={t("discoverLike", { name: game.name })} onClick={like}><ThumbsUp size={16} aria-hidden="true" /></button>
      <button type="button" className="ga-rate-thumb" data-kind="no" aria-label={t("discoverDislike", { name: game.name })} title={t("discoverDislike", { name: game.name })} onClick={dislike}><ThumbsDown size={16} aria-hidden="true" /></button>
    </span> : null}
  </>;
}
