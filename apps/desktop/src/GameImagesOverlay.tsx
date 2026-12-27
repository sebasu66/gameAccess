/**
 * The pictures of one game (docs/GUI_DESIGN.md §4.57): a layer on the smoke that shows every shape the library draws
 * (gameCard.ts: cover, hive, horizontal, banner), each as it looks now, and changes any of them for a picture on this
 * PC, a web address or, with the player's SteamGridDB key, one of the pictures published there. Every change applies
 * at once. Opened from the game's Personalization section (DigitalGameOptions).
 */
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { heroArt } from "./activity/activityFeed";
import { GaButton, GaClose } from "./components/ga/Buttons";
import { GaSmoke } from "./components/ga/GaSmoke";
import { ArtworkFallback, GameWideArt } from "./GameArt";
import { ART_FRAMES, ART_SLOTS, gameCardKey, getGameCard, setGameCard, useGameCards, withArt, type ArtFrame, type ArtSlot, type GameCard } from "./gameCard";
import OwnArt, { frameStyle, readOwnPicture } from "./gameImages";
import { useI18n } from "./i18n";
import type { TranslationKey } from "./i18n";
import { useCovers } from "./library-hive/covers";
import { hasTauriRuntime } from "./native";
import SteamCover from "./SteamCover";
import { gridDemo, gridList, useGridState, type GridArt } from "./steamGridArt";
import type { CatalogGame } from "./types";
import "./game-images.css";

const SLOT_TEXT: Record<ArtSlot, { name: TranslationKey; where: TranslationKey }> = {
  cover: { name: "artSlotCover", where: "artSlotCoverWhere" },
  hex: { name: "artSlotHex", where: "artSlotHexWhere" },
  header: { name: "artSlotHeader", where: "artSlotHeaderWhere" },
  banner: { name: "artSlotBanner", where: "artSlotBannerWhere" },
};
const FRAME_TEXT: Record<ArtFrame, TranslationKey> = { start: "artFrameStart", end: "artFrameEnd", whole: "artFrameWhole" };

/** The longest side a picture keeps in the browser preview, where it is stored inside the card itself. */
const PREVIEW_MAX: Record<ArtSlot, number> = { cover: 900, hex: 1024, header: 920, banner: 1920 };

/** Browser preview only: there are no paths there, so the chosen file is shrunk and stored as the picture itself. */
async function asDataUrl(file: File, longest: number): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", .85);
}

/** A source is only assigned when it can really be shown. */
async function checkPicture(source: string): Promise<void> {
  const url = await readOwnPicture(source);
  await new Promise<void>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("not a picture"));
    image.src = url;
  });
}

/** The picture one shape shows now, drawn by the same pieces its view uses. */
function SlotPicture({ game, slot, card }: { game: CatalogGame; slot: ArtSlot; card: GameCard }) {
  const covers = useCovers([game]);
  if (slot === "cover") return <SteamCover game={game} />;
  if (slot === "header") return <GameWideArt game={game} lazy={false} />;
  if (slot === "banner") {
    const wide = game.hero_image ?? (game.app_id ? heroArt(game.app_id) : null) ?? game.header_image;
    return <OwnArt game={game} slot="banner" fallback={wide ? <img src={wide} alt="" draggable={false} /> : <ArtworkFallback name={game.name} />} />;
  }
  const source = covers(game);
  // The hive shows its own picture filling the shape and any other whole (library-hive/covers.ts).
  return source ? <img src={source} alt="" draggable={false} style={card.hex ? frameStyle(card.frame?.hex) : frameStyle("whole")} />
    : <ArtworkFallback name={game.name} />;
}

/** The SteamGridDB pictures of one shape; asked only for the shape the player is looking at. */
function GridPicker({ game, slot, current, disabled, onPick }: { game: CatalogGame; slot: ArtSlot; current?: string; disabled: boolean; onPick: (url: string) => void }) {
  const { t } = useI18n();
  const grid = useGridState();
  const connected = grid.connected || gridDemo();
  const appId = game.app_id ?? null;
  const [list, setList] = useState<{ slot: ArtSlot; items: GridArt[] } | "failed" | null>(null);
  useEffect(() => {
    if (!connected || !appId) return;
    let live = true;
    setList(null);
    gridList(appId, slot).then(items => { if (live) setList({ slot, items }); }, () => { if (live) setList("failed"); });
    return () => { live = false; };
  }, [connected, appId, slot]);

  const body = () => {
    if (!appId) return <p className="ga-hint">{t("artGridNoSteam")}</p>;
    if (!connected) return <p className="ga-hint">{t("artGridNoKey")}</p>;
    if (list === "failed") return <p className="ga-status is-error" role="alert">{t("artGridFailed")}</p>;
    if (!list || list.slot !== slot) return <p className="ga-status" role="status">{t("artGridLoading")}</p>;
    if (!list.items.length) return <p className="ga-hint">{t("artGridEmpty")}</p>;
    return <div className="ga-game-images-gallery" data-slot={slot}>
      {list.items.map((item, index) => <button key={item.url} type="button" className="ga-pick" disabled={disabled}
        aria-pressed={current === item.url} aria-label={t("artGridUse", { n: index + 1, width: item.width, height: item.height })}
        title={`${item.width} × ${item.height}`} onClick={() => onPick(item.url)}>
        <span className="ga-game-images-frame"><img src={item.thumb} alt="" loading="lazy" draggable={false} /></span>
      </button>)}
    </div>;
  };

  return <section className="ga-group">
    <h3 className="ga-label">{t("artGridSection")}</h3>
    {gridDemo() ? <p className="ga-hint">{t("artGridDemo")}</p> : null}
    {body()}
  </section>;
}

export default function GameImagesOverlay({ game, onClose, onChange }: { game: CatalogGame; onClose: () => void; /** The card as it was saved. */ onChange?: (card: GameCard) => void }) {
  const { t } = useI18n();
  const card = useGameCards()[gameCardKey(game)] ?? {};
  const [slot, setSlot] = useState<ArtSlot>("cover");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const source = card[slot];
  useEffect(() => { setError(""); setAddress(""); }, [slot]);

  const save = (next: GameCard) => { const saved = setGameCard(game, next); onChange?.(saved); };
  const assign = async (target: ArtSlot, make: () => Promise<string | null>) => {
    setBusy(true); setError("");
    try {
      const picked = await make();
      if (!picked) return;
      await checkPicture(picked);
      save(withArt(getGameCard(game), target, picked));
      setAddress("");
    } catch { setError(t("artImagesUnreadable")); }
    finally { setBusy(false); }
  };

  const pickFile = () => {
    if (!hasTauriRuntime()) { file.current?.click(); return; }
    void assign(slot, async () => {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const picked = await open({ multiple: false, directory: false, filters: [{ name: t("artImagesFilter"), extensions: ["png", "jpg", "jpeg", "webp", "gif"] }] });
      return typeof picked === "string" ? picked : null;
    });
  };
  const previewFile = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (chosen) void assign(slot, () => asDataUrl(chosen, PREVIEW_MAX[slot]));
  };
  const everywhere = () => save(ART_SLOTS.reduce((next, target) => withArt(next, target, source), getGameCard(game)));
  const allSteam = () => save(ART_SLOTS.reduce((next, target) => withArt(next, target, undefined), getGameCard(game)));
  const origin = (target: ArtSlot): TranslationKey => card[target] ? "artImagesOwn" : target === "hex" && card.cover ? "artImagesFromCover" : "artImagesSteam";

  return <GaSmoke className="ga-game-images is-card" label={t("artImagesTitle")} onClose={onClose}>
    <header className="ga-game-images-head">
      <div className="ga-stack ga-stack-sm">
        <span className="ga-label">{card.name ?? game.name}</span>
        <h2 className="ga-heading">{t("artImagesTitle")}</h2>
        <p className="ga-hint">{t("artImagesLead")}</p>
      </div>
      <GaClose label={t("close")} onClick={onClose} data-autofocus />
    </header>
    <div className="ga-game-images-body">
      <div className="ga-game-images-slots" role="group" aria-label={t("artImagesSlots")}>
        {ART_SLOTS.map(target => <button key={target} type="button" className="ga-pick" data-slot={target} aria-pressed={slot === target} onClick={() => setSlot(target)}>
          <span className="ga-game-images-frame"><SlotPicture game={game} slot={target} card={card} /></span>
          <span className="ga-label">{t(SLOT_TEXT[target].name)}</span>
          <span className="ga-hint">{t(origin(target))}</span>
        </button>)}
      </div>
      <div className="ga-stack ga-stack-lg ga-game-images-editor">
        <section className="ga-group">
          <h3 className="ga-label">{t(SLOT_TEXT[slot].name)}</h3>
          <p className="ga-hint">{t(SLOT_TEXT[slot].where)}</p>
          <div className="ga-actions">
            <GaButton variant="primary" disabled={busy} onClick={pickFile}>{t("artImagesPick")}</GaButton>
            {source ? <GaButton disabled={busy} onClick={() => save(withArt(getGameCard(game), slot, undefined))}>{t("artImagesReset")}</GaButton> : null}
            {source ? <GaButton disabled={busy} onClick={everywhere}>{t("artImagesEverywhere")}</GaButton> : null}
            {ART_SLOTS.some(target => card[target]) ? <GaButton disabled={busy} onClick={allSteam}>{t("artImagesResetAll")}</GaButton> : null}
          </div>
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={previewFile} />
          {error ? <p className="ga-status is-error" role="alert">{error}</p> : null}
        </section>
        {source ? <label className="ga-path-control"><span>{t("artFrame")}</span>
          <select value={card.frame?.[slot] ?? ""} disabled={busy} onChange={event => save(withArt(getGameCard(game), slot, source, (event.target.value || null) as ArtFrame | null))}>
            <option value="">{t("artFrameCenter")}</option>
            {ART_FRAMES.map(frame => <option key={frame} value={frame}>{t(FRAME_TEXT[frame])}</option>)}
          </select></label> : null}
        <form className="ga-group" data-no-autofocus onSubmit={event => { event.preventDefault(); const url = address.trim(); if (url) void assign(slot, async () => url); }}>
          <label className="ga-path-control"><span>{t("artImagesAddress")}</span>
            <input value={address} disabled={busy} spellCheck={false} placeholder="https://…" onChange={event => setAddress(event.target.value)} /></label>
          <div className="ga-actions"><GaButton type="submit" disabled={busy || !/^https?:\/\//i.test(address.trim())}>{t("artImagesUseAddress")}</GaButton></div>
        </form>
        <GridPicker game={game} slot={slot} current={source} disabled={busy} onPick={url => void assign(slot, async () => url)} />
      </div>
    </div>
  </GaSmoke>;
}
