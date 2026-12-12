import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useI18n } from "./i18n";
import { burnAway } from "./motion/burnAway";
import { gsap } from "./motion/gsap";
import type { CatalogGame } from "./types";
import "./discover-rate.css";

/** How long the pointer rests on a card before the two thumbs show. */
const DWELL_MS = 650;

/**
 * The thumbs of the store's cards (discovery mode, Seba 2026-12-02). They show once the pointer has rested on a card.
 *
 * - **Dislike**: the card turns grey and burns away from the bottom up into ash; when it is gone the choice is saved
 *   (the list closes the gap) and the notice says the taste profile was updated.
 * - **Like**: a reflection runs up the card from bottom to top and a stamp is printed on its corner.
 *
 * Only transforms, opacity and one mask move, and the flecks are removed when they finish: nothing loops.
 */
export default function DiscoverRate({ game, preference, onRate, shell, art }: { game: CatalogGame; preference?: 1 | -1; onRate: (game: CatalogGame, value: 1 | -1) => void; shell: RefObject<HTMLElement>; art: RefObject<HTMLElement> }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(false);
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
    setBusy(true); setFresh(true);
    onRate(game, 1);
    if (card) {
      const sheen = document.createElement("span");
      sheen.className = "ga-rate-sheen"; sheen.setAttribute("aria-hidden", "true");
      card.append(sheen);
      gsap.fromTo(sheen, { yPercent: 110 }, { yPercent: -110, duration: 0.85, ease: "power2.inOut", onComplete: () => { sheen.remove(); setBusy(false); } });
    } else setBusy(false);
    window.setTimeout(() => setFresh(false), 1800);
  };

  const dislike = () => {
    const card = art.current, host = shell.current;
    if (busy) return;
    if (!card || !host) { onRate(game, -1); return; }
    setBusy(true); setAsking(false);
    burnAway(card, host, () => { setBusy(false); onRate(game, -1); });
  };

  return <>
    {preference === 1 ? <span className={`ga-rate-stamp${fresh ? " is-new" : ""}`} title={t("discoverLiked")}><ThumbsUp size={12} aria-hidden="true" /><b>{t("discoverLiked")}</b></span> : null}
    {asking && !busy ? <span className="ga-rate-thumbs" style={{ ["--ga-rate-art-bottom" as string]: `${(art.current?.offsetTop ?? 0) + (art.current?.offsetHeight ?? 0)}px` }}>
      <button type="button" className="ga-rate-thumb" data-on={preference === 1 || undefined} aria-label={t("discoverLike", { name: game.name })} title={t("discoverLike", { name: game.name })} onClick={like}><ThumbsUp size={16} aria-hidden="true" /></button>
      <button type="button" className="ga-rate-thumb" data-kind="no" aria-label={t("discoverDislike", { name: game.name })} title={t("discoverDislike", { name: game.name })} onClick={dislike}><ThumbsDown size={16} aria-hidden="true" /></button>
    </span> : null}
  </>;
}
