import { genreLabels } from "./libraryGenres";
import { useEffect, useRef, useState } from "react";
import { gsap, motionOk, useGSAP } from "./motion/gsap";
import { cachedSpotlight, onSpotlightChanged, prefetchSpotlight, type Slide } from "./spotlightSlides";
import { useI18n } from "./i18n";
import { GaButton } from "./components/ga/Buttons";
import { trimmedLogo } from "./DetailSheet";
import type { CatalogGame } from "./types";

const ROTATE_MS = 7000;

/** Days since release, or null when the date is unknown or in the future. */
export function daysSinceRelease(date: string | null | undefined, now = Date.now()): number | null {
  const time = date ? Date.parse(date) : NaN;
  if (!Number.isFinite(time) || time > now) return null;
  return Math.floor((now - time) / 86400000);
}

/** The colour that prevails in a picture (its average, a little more vivid); null when the picture cannot be read. */
const tints = new Map<string, Promise<string | null>>();
function prevailingColor(url: string): Promise<string | null> {
  let found = tints.get(url);
  if (!found) {
    found = new Promise<string | null>(resolve => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onerror = () => resolve(null);
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = 24; canvas.height = 8;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (!context) { resolve(null); return; }
          context.drawImage(image, 0, 0, 24, 8);
          const { data } = context.getImageData(0, 0, 24, 8);
          let r = 0, g = 0, b = 0;
          for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
          const n = data.length / 4;
          // Lifted to a medium brightness: the average of a dark picture alone would not show as a colour.
          const lift = Math.min(2.4, 120 / Math.max(1, r / n, g / n, b / n));
          resolve(`rgb(${Math.round(r / n * lift)} ${Math.round(g / n * lift)} ${Math.round(b / n * lift)})`);
        } catch { resolve(null); }
      };
      image.src = url;
    });
    tints.set(url, found);
  }
  return found;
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
      if (field) box.style.setProperty("--ga-spotlight-art-left", `${Math.max(0, Math.round(field.getBoundingClientRect().right - box.getBoundingClientRect().left))}px`);
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(box);
    return () => watch.disconnect();
  }, [game?.id]);
  const picture = layers[front];
  useEffect(() => {
    const box = root.current;
    if (!box || !picture) return undefined;
    let alive = true;
    void prevailingColor(picture).then(color => { if (alive && color) box.style.setProperty("--ga-spotlight-tint", color); });
    return () => { alive = false; };
  }, [picture]);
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
      {layers.map((url, layer) => url ? <img key={layer} className="ga-spotlight-image" data-front={layer === front || undefined} src={url} alt="" /> : null)}
      <div className="ga-spotlight-content">
        <span className="ga-spotlight-eyebrow">{eyebrow}{game.genres?.length ? ` · ${genreLabels(game.genres).slice(0, 2).join(" · ")}` : ""}</span>
        {logo && logo !== "none"
          ? <h2 className="ga-spotlight-title has-logo" key={game.id}><img src={logo.src} alt={game.name} draggable={false} style={{ ["--ga-logo-aspect" as string]: logo.aspect.toFixed(3) }} onError={() => setLogo("none")} /></h2>
          : <h2 className={logo === null ? "ga-spotlight-title is-waiting" : "ga-spotlight-title"} key={game.id} style={{ ["--ga-spotlight-art" as string]: `url("${layers[front]}")` }}>{game.name}</h2>}
        <div className="ga-spotlight-actions"><GaButton variant="secondary" onClick={() => onOpen(game)}>{t("spotlightOpen")}</GaButton></div>
      </div>
      {slides.length > 1 ? (
        <div className="ga-spotlight-dots">
          {slides.map(({ game: item }, dot) => <button key={item.id} type="button" className="ga-spotlight-dot" data-active={dot === index % slides.length || undefined} aria-label={item.name} title={item.name} onClick={() => setIndex(dot)}><i style={dot === index % slides.length ? { animationDuration: `${ROTATE_MS}ms` } : undefined} /></button>)}
        </div>
      ) : null}
    </section>
  );
}
