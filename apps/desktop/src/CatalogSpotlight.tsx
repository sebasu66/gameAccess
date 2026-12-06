import { genreLabels } from "./libraryGenres";
import { useEffect, useRef, useState } from "react";
import { gsap, motionOk, useGSAP } from "./motion/gsap";
import { cachedSpotlight, onSpotlightChanged, prefetchSpotlight, type Slide } from "./spotlightSlides";
import { useI18n } from "./i18n";
import { trimmedLogo } from "./DetailSheet";
import type { CatalogGame } from "./types";

const ROTATE_MS = 7000;

/** Days since release, or null when the date is unknown or in the future. */
export function daysSinceRelease(date: string | null | undefined, now = Date.now()): number | null {
  const time = date ? Date.parse(date) : NaN;
  if (!Number.isFinite(time) || time > now) return null;
  return Math.floor((now - time) / 86400000);
}

/** Pictures read back from the canvas (the CDN allows it), once each. */
const readable = new Map<string, Promise<HTMLImageElement | null>>();
function readableImage(url: string): Promise<HTMLImageElement | null> {
  let found = readable.get(url);
  if (!found) {
    found = new Promise<HTMLImageElement | null>(resolve => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onerror = () => resolve(null);
      image.onload = () => resolve(image);
      image.src = url;
    });
    readable.set(url, found);
  }
  return found;
}

const EDGE_ROWS = 5;
/**
 * The colours of the picture's four straight edges (the picture is shown whole): a small patch at each of `EDGE_ROWS`
 * heights on the left and on the right, and at each of `EDGE_ROWS` widths at the top and at the bottom (`steps` patches when given).
 * `aspect` (width / height) is the shape the picture is cropped to when it is shown (`slice`): the edges are then those of the visible part.
 * Null when unreadable.
 */
export async function edgeColors(url: string, inset = 0, aspect?: number, steps = EDGE_ROWS): Promise<{ left: string[]; right: string[]; top: string[]; bottom: string[] } | null> {
  const image = await readableImage(url);
  if (!image) return null;
  try {
    const { naturalWidth: fullWidth, naturalHeight: fullHeight } = image;
    // The part of the picture that shows: all of it, or what is left after it is cropped to `aspect`.
    const width = aspect && fullWidth / fullHeight > aspect ? fullHeight * aspect : fullWidth;
    const height = aspect && fullWidth / fullHeight < aspect ? fullWidth / aspect : fullHeight;
    const left = (fullWidth - width) / 2, top = (fullHeight - height) / 2;
    const patch = Math.max(2, Math.round(width / 160));
    const canvas = document.createElement("canvas");
    canvas.width = patch; canvas.height = patch;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    const average = (x: number, y: number) => {
      context.clearRect(0, 0, patch, patch);
      context.drawImage(image, left + x, top + y, patch, patch, 0, 0, patch, patch);
      const { data } = context.getImageData(0, 0, patch, patch);
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
      const n = data.length / 4;
      return `rgb(${Math.round(r / n)} ${Math.round(g / n)} ${Math.round(b / n)})`;
    };
    const clamp = (value: number, size: number) => Math.max(0, Math.min(size - patch, value));
    const side = (x: number) => Array.from({ length: steps }, (_, row) => average(x, clamp(height * (row + .5) / steps - patch / 2, height)));
    const line = (y: number) => Array.from({ length: steps }, (_, col) => average(clamp(width * (col + .5) / steps - patch / 2, width), y));
    const away = Math.round(width * inset), awayY = Math.round(height * inset);
    return { left: side(away), right: side(width - patch - away), top: line(awayY), bottom: line(height - patch - awayY) };
  } catch { return null; }
}

/**
 * Banner at the top of the catalog: the games the Steam store features now (or, without them, the ones that came out
 * these days), one at a time. The slides (game and a wide image that really loads) are fetched early
 * (spotlightSlides.ts), so the banner is complete when the catalog appears. The visible layer is never replaced (no flicker); the title enters letter by letter.
 */
export default function CatalogSpotlight({ exclude, onOpen }: { exclude: (game: CatalogGame) => boolean; onOpen: (game: CatalogGame) => void }) {
  const { t } = useI18n();
  const pick = (all: Slide[] | null) => (all ?? []).filter(slide => !exclude(slide.game)).slice(0, 5);
  const [slides, setSlides] = useState<Slide[]>(() => pick(cachedSpotlight()));
  const [index, setIndex] = useState(0);
  const [layers, setLayers] = useState<[string, string]>(() => [slides[0]?.url ?? "", ""]);
  const [front, setFront] = useState(0);
  const root = useRef<HTMLElement>(null);
  const excludeRef = useRef(exclude);
  excludeRef.current = exclude;

  useEffect(() => {
    let alive = true;
    const choose = (all: Slide[]) => {
      if (!alive) return;
      const chosen = all.filter(slide => !excludeRef.current(slide.game)).slice(0, 5);
      setSlides(chosen);
      setIndex(0);
      if (chosen[0]) { setLayers([chosen[0].url, ""]); setFront(0); }
    };
    if (!slides.length) void prefetchSpotlight().then(choose);
    // New games in the catalog (its daily update): the banner shows them without reopening the app.
    const stop = onSpotlightChanged(() => choose(cachedSpotlight() ?? []));
    return () => { alive = false; stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const slide = slides[index % Math.max(1, slides.length)];
  const game = slide?.game;
  // The game's logo (the one of its detail sheet) in place of the title; without it, the name in heavy type with the picture showing through.
  const [logo, setLogo] = useState<{ id: string; src: string; aspect: number } | "none" | null>(null);
  const appId = game?.app_id;
  useEffect(() => {
    let alive = true;
    setLogo(appId ? null : "none");
    if (appId) void trimmedLogo(`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/logo.png`).then(found => { if (alive) setLogo(found === "none" ? "none" : { id: String(appId), ...found }); });
    return () => { alive = false; };
  }, [appId]);
  // The banner reaches up behind the path (breadcrumb) of the screen while it is shown.
  useEffect(() => {
    document.documentElement.dataset.gaSpotlight = "";
    return () => { delete document.documentElement.dataset.gaSpotlight; };
  }, []);
  // The picture starts where the search field ends; the colour that prevails in it fills the space on its left.
  useEffect(() => {
    const box = root.current;
    if (!box) return undefined;
    const place = () => {
      const field = box.parentElement?.querySelector<HTMLElement>(".search-box");
      // A little before the end of the search field (--ga-spotlight-art-shift), so the logo may just touch the picture.
      const shift = Number.parseFloat(getComputedStyle(box).getPropertyValue("--ga-spotlight-art-shift")) || 0;
      if (field) box.style.setProperty("--ga-spotlight-art-left", `${Math.max(0, Math.round(field.getBoundingClientRect().right - box.getBoundingClientRect().left - shift))}px`);
      // The picture is shown whole: the banner is as tall as the picture is at its width, so a stretched window does not crop it.
      const left = Number.parseFloat(box.style.getPropertyValue("--ga-spotlight-art-left")) || box.getBoundingClientRect().width * .38;
      const [ratioW, ratioH] = getComputedStyle(box).getPropertyValue("--ga-spotlight-art-ratio").split("/").map(Number.parseFloat);
      if (ratioW > 0 && ratioH > 0) box.style.setProperty("--ga-spotlight-art-h", `${Math.round((box.getBoundingClientRect().width - left) * ratioH / ratioW)}px`);
      // Flush with the frame at the top, whatever the screen's own padding is: only while the room is not scrolled.
      const room = box.closest<HTMLElement>(".library-room");
      if (room && room.scrollTop === 0) {
        const root = getComputedStyle(document.documentElement);
        const frameTop = (Number.parseFloat(root.getPropertyValue("--ga-frame-offset")) || 0) + (Number.parseFloat(root.getPropertyValue("--ga-frame-top")) || 0);
        const gap = Math.round(box.getBoundingClientRect().top - frameTop);
        const lift = Number.parseFloat(box.style.getPropertyValue("--ga-spotlight-lift")) || 0;
        if (Math.abs(gap) >= 1 && frameTop > 0) box.style.setProperty("--ga-spotlight-lift", `${Math.max(0, lift + gap)}px`);
      }
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(box);
    return () => watch.disconnect();
  }, [game?.id]);
  // Each layer (a picture and the colour wash on its left) carries its own colours, so both fade in and out together.
  useEffect(() => {
    const box = root.current;
    if (!box) return undefined;
    let alive = true;
    const paint = () => {
      box.querySelectorAll<HTMLElement>(".ga-spotlight-layer").forEach(layer => {
        const url = layer.dataset.url;
        if (!url) return;
        void edgeColors(url).then(colors => {
          if (!alive || !colors || layer.dataset.url !== url) return;
          colors.left.forEach((color, row) => layer.style.setProperty(`--ga-spotlight-edge-${row}`, color));
          colors.right.forEach((color, row) => layer.style.setProperty(`--ga-spotlight-redge-${row}`, color));
          layer.dataset.ready = "";
        });
      });
    };
    paint();
    const watch = new ResizeObserver(paint);
    watch.observe(box);
    return () => { alive = false; watch.disconnect(); };
  }, [layers]);
  // A slow drift of the picture with the pointer: the letters of the fallback title show a different part of it.
  const drift = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--ga-spotlight-px", ((event.clientX - box.left) / box.width - .5).toFixed(3));
    event.currentTarget.style.setProperty("--ga-spotlight-py", ((event.clientY - box.top) / box.height - .5).toFixed(3));
  };
  // Rotation: the next image (already decoded) goes on the hidden layer, then the layers swap.
  useEffect(() => {
    if (!slide || layers[front] === slide.url) return;
    const next = front ? 0 : 1;
    setLayers(current => (next ? [current[0], slide.url] : [slide.url, current[1]]));
    setFront(next);
  }, [slide?.url]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = window.setTimeout(() => setIndex(value => (value + 1) % slides.length), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [index, slides.length]);

  useGSAP(() => {
    if (!root.current || !motionOk() || !game) return;
    gsap.fromTo(root.current.querySelectorAll(".ga-spotlight-eyebrow, .ga-spotlight-actions"), { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: .6, stagger: .08, delay: .12, ease: "power3.out" });
  }, { dependencies: [game?.id], scope: root });

  if (!game) return null;
  const days = daysSinceRelease(game.release_date);
  const eyebrow = slide.featured ? t("spotlightFeatured") : days === null ? t("spotlightNew") : days === 0 ? t("spotlightToday") : days === 1 ? t("spotlightOneDay") : t("spotlightDays", { days });
  return (
    <section ref={root} className="ga-spotlight" aria-label={t("spotlightLabel")} onPointerMove={drift}>
      {layers.map((url, layer) => url ? <div key={layer} className="ga-spotlight-layer" data-url={url} data-front={layer === front || undefined}><i className="ga-spotlight-wash" /><div className="ga-spotlight-art"><img className="ga-spotlight-image" src={url} alt="" /><i className="ga-spotlight-wash-right" /></div></div> : null)}
      <button type="button" className="ga-spotlight-open" aria-label={`${t("spotlightOpen")}: ${game.name}`} onClick={() => onOpen(game)} />
      <div className="ga-spotlight-content">
        <span className="ga-spotlight-eyebrow">{eyebrow}{game.genres?.length ? ` · ${genreLabels(game.genres).slice(0, 2).join(" · ")}` : ""}</span>
        {logo && logo !== "none"
          ? <h2 className="ga-spotlight-title has-logo" key={game.id}><img src={logo.src} alt={game.name} draggable={false} style={{ ["--ga-logo-aspect" as string]: logo.aspect.toFixed(3) }} onError={() => setLogo("none")} /></h2>
          : <h2 className={logo === null ? "ga-spotlight-title is-waiting" : "ga-spotlight-title"} key={game.id} style={{ ["--ga-spotlight-art" as string]: `url("${layers[front]}")` }}>{game.name}</h2>}
      </div>
      {slides.length > 1 ? (
        <div className="ga-spotlight-dots">
          {slides.map(({ game: item }, dot) => <button key={item.id} type="button" className="ga-spotlight-dot" data-active={dot === index % slides.length || undefined} aria-label={item.name} title={item.name} onClick={() => setIndex(dot)}><i style={dot === index % slides.length ? { animationDuration: `${ROTATE_MS}ms` } : undefined} /></button>)}
        </div>
      ) : null}
    </section>
  );
}
