/**
 * The pictures the player chose for a game (gameCard.ts), drawn wherever the library shows that shape. Each one is a
 * picture on this PC, a web address (SteamGridDB's, say) or, in the browser preview, the picture itself as a data URL.
 * The window may only load Steam's pictures and has no file access, so the native side reads them (own_cover_picture),
 * once per source.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useCollectionCover } from "./collections/collectionCovers";
import { gameCardKey, useGameCards, type ArtFrame, type ArtSlot } from "./gameCard";
import { hasTauriRuntime } from "./native";
import { galleryUrl, isGalleryRef } from "./collections/gallery";
import { readAsset } from "./collections/designStore";
import { retainSessionImage } from "./sessionImages";

const read = new Map<string, Promise<string>>();
export function readOwnPicture(source: string): Promise<string> {
  if (source.startsWith("data:")) return Promise.resolve(source);
  // Una de las que vienen con la aplicación (gallery.ts): ya está en la interfaz.
  if (isGalleryRef(source)) {
    const url = galleryUrl(source);
    return url ? Promise.resolve(url) : Promise.reject(new Error("unknown gallery picture"));
  }
  // One a design's author uploaded (collections/designStore.ts): `asset:<file>`.
  if (source.startsWith("asset:")) return readAsset(source.slice(6));
  let found = read.get(source);
  if (!found) {
    // Without Tauri (browser preview) only a web address can be shown, as it is.
    found = hasTauriRuntime() ? invoke<string>("own_cover_picture", { source })
      : /^https?:/i.test(source) ? Promise.resolve(source) : Promise.reject(new Error("no file access"));
    found.catch(() => read.delete(source));
    read.set(source, found);
  }
  return found;
}

/** Several pictures at once: each source as the page can show it, or false when it cannot be read. */
export function useOwnPictures(sources: ReadonlyArray<string | undefined>): ReadonlyMap<string, string | false> {
  const [pictures, setPictures] = useState<ReadonlyMap<string, string | false>>(new Map());
  const wanted = [...new Set(sources.filter((source): source is string => Boolean(source)))];
  const key = wanted.join("\n");
  useEffect(() => {
    let live = true;
    const put = (source: string, picture: string | false) => {
      if (live) setPictures(current => current.get(source) === picture ? current : new Map(current).set(source, picture));
    };
    for (const source of wanted) void readOwnPicture(source).then(url => put(source, url), () => put(source, false));
    return () => { live = false; };
  }, [key]);
  return pictures;
}

/** The framing of a picture in an HTML box. */
export const frameStyle = (frame?: ArtFrame): CSSProperties => ({
  objectFit: frame === "whole" ? "contain" : "cover",
  objectPosition: frame === "start" ? "left top" : frame === "end" ? "right bottom" : "center",
});

/** The same framing for an SVG `<image>` (the hive). */
export const frameAspect = (frame?: ArtFrame) =>
  frame === "whole" ? "xMidYMid meet" : frame === "start" ? "xMinYMin slice" : frame === "end" ? "xMaxYMax slice" : "xMidYMid slice";

type Keyed = { app_id?: number | null; id?: number };
type Props = {
  game: Keyed; slot: ArtSlot; className?: string; lazy?: boolean;
  /** Steam's picture: shown when the player set none, while theirs is read, and when it cannot be. */
  fallback: ReactNode;
};

export default function OwnArt(props: Props) {
  const card = useGameCards()[gameCardKey({ app_id: props.game.app_id ?? null, id: props.game.id ?? props.game.app_id ?? 0 })];
  const own = useCollectionCover(gameCardKey({ app_id: props.game.app_id ?? null, id: props.game.id ?? props.game.app_id ?? 0 }));
  const source = (props.slot === "cover" ? own : undefined) ?? card?.[props.slot];
  return source ? <OwnPicture key={source} {...props} source={source} frame={card?.frame?.[props.slot]} /> : <>{props.fallback}</>;
}

function OwnPicture({ source, frame, className, lazy, fallback }: Props & { source: string; frame?: ArtFrame }) {
  const picture = useOwnPictures([source]).get(source);
  const [broken, setBroken] = useState(false);
  if (!picture || broken) return <>{fallback}</>;
  return <img className={className} src={picture} alt="" draggable={false} loading={lazy ? "lazy" : undefined}
    style={frameStyle(frame)} onLoad={event => retainSessionImage(picture, event.currentTarget)} onError={() => setBroken(true)} />;
}
