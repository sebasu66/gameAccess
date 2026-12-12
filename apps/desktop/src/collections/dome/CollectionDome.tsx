import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import gsap from "gsap";
import BigPlayConfirm from "../../BigPlayConfirm";
import { useGameCards, gameCardKey } from "../../gameCard";
import { useOwnPictures } from "../../gameImages";
import { useI18n } from "../../i18n";
import { useCollectionPage } from "../collectionPageServices";
import type { CatalogGame } from "../../types";
import {
  getDomeLayout, isOffscreen, itemIndexAt, lightFalloff, poseTransform, sampleSurface, screenToPlanar, wrapCentered,
  writePose, type Focus, type TilePose,
} from "./domeMath";
import { useInfiniteDrag, usePointerFocus } from "./useDomeMotion";
import "./collection-dome.css";

/**
 * La distribución **«domo»** de una colección (vault/Colecciones.md): una pared de carátulas sin fin sobre un cuenco,
 * con lupa bajo el puntero y arrastre con inercia. **No tiene tope de juegos:** solo existen las baldosas que entran en
 * pantalla, y a medida que se arrastra se reciclan y reciben el juego que toca en ese lugar; su imagen se pide recién
 * entonces. Con pocos juegos se repiten (la pared es infinita). El clic pregunta antes de jugar, como en pantalla grande.
 */
const steam = (appId: number, file: string) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/${file}`;
/** Las imágenes que se prueban, en orden: la propia, la vertical de Steam, la del catálogo y la apaisada. */
const artOf = (game: CatalogGame, own?: string, wide = false): string[] => {
  const tall = [game.app_id ? steam(game.app_id, "library_600x900.jpg") : undefined, game.capsule_image ?? undefined];
  const flat = [game.header_image ?? undefined, game.app_id ? steam(game.app_id, "library_hero.jpg") : undefined];
  return [own, ...(wide ? [...flat, ...tall] : [...tall, ...flat])].filter((source): source is string => Boolean(source));
};

interface Tile { root: HTMLButtonElement | null; image: HTMLImageElement | null; name: HTMLSpanElement | null; shade: HTMLSpanElement | null; index: number; pose: TilePose; sources: string[] }
const emptyTile = (): Tile => ({ root: null, image: null, name: null, shade: null, index: -1, pose: { x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0 }, sources: [] });

export default function CollectionDome({ games, art: artKind }: {
  games: readonly CatalogGame[];
  /** Qué imagen se muestra: la portada vertical o la apaisada. */
  art?: "cover" | "wide";
}) {
  const { t } = useI18n();
  const services = useCollectionPage();
  const stage = useRef<HTMLDivElement>(null);
  const tiles = useRef<Tile[]>([]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [asking, setAsking] = useState<CatalogGame | null>(null);
  const layout = useMemo(() => getDomeLayout(size.width || 1, size.height || 1), [size]);
  const count = size.width ? layout.cols * layout.rows : 0;
  const drag = useInfiniteDrag(stage);
  const focus = usePointerFocus(stage);

  const cards = useGameCards();
  const ownSources = games.map(game => cards[gameCardKey(game)]?.cover);
  const pictures = useOwnPictures(ownSources);
  const art = useMemo(() => games.map((game, index) => artOf(game, ownSources[index] ? pictures.get(ownSources[index]!) || undefined : undefined, artKind === "wide")),
    [games, pictures, cards, artKind]);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const read = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [games.length > 0]);

  // Un solo bucle: cada baldosa reciclada se acomoda sobre el cuenco y la lupa.
  useEffect(() => {
    if (!count || !games.length) return;
    tiles.current.length = count;
    for (const tile of tiles.current) if (tile) tile.index = -1;
    const lens: Focus = { x: 0, y: 0, strength: 0 };
    const render = (_time: number, deltaMs: number) => {
      const dt = Math.min(deltaMs, 64) / 1000;
      drag.step(dt);
      focus.step(dt);
      const { cols, rows, cellWidth, cellHeight } = layout;
      const { x: ox, y: oy } = drag.state.current;
      const pointer = focus.state.current;
      const at = screenToPlanar(pointer.x, pointer.y, pointer.strength, layout);
      lens.x = at.x; lens.y = at.y; lens.strength = pointer.strength;
      for (let i = 0; i < count; i++) {
        const tile = tiles.current[i], el = tile?.root;
        if (!tile || !el) continue;
        const x = wrapCentered((i % cols) * cellWidth + ox, cols * cellWidth);
        const y = wrapCentered(((i / cols) | 0) * cellHeight + oy, rows * cellHeight);
        const surface = sampleSurface(x, y, lens, layout);
        const culled = isOffscreen(x, y, surface.z, layout);
        el.style.visibility = culled ? "hidden" : "visible";
        if (culled) continue;
        // El contenido sigue al plano y no a la baldosa: así, al reciclarse, trae el juego de ese lugar.
        const index = itemIndexAt(Math.round((x - ox) / cellWidth), Math.round((y - oy) / cellHeight), games.length);
        if (tile.index !== index) show(tile, index, games[index], art[index], t("domeOpen", { name: games[index].name }));
        el.style.transform = poseTransform(writePose(tile.pose, x, y, surface));
        el.style.zIndex = String(Math.round(surface.z) + 1000);
        if (tile.shade) tile.shade.style.opacity = String(Math.pow(lightFalloff(x, y, lens, layout), .9) * .8);
      }
    };
    gsap.ticker.add(render);
    render(0, 16);
    return () => gsap.ticker.remove(render);
  }, [count, layout, games, art, drag, focus, t]);

  if (!games.length) return <p className="ga-race-empty">{t("colRaceEmpty")}</p>;

  const nearest = () => {
    let best: Tile | null = null;
    let distance = Infinity;
    for (const tile of tiles.current) {
      const away = Math.hypot(tile.pose.x, tile.pose.y);
      if (away < distance) { distance = away; best = tile; }
    }
    return best;
  };
  const keys = (event: KeyboardEvent) => {
    const s = drag.state.current, { cellWidth, cellHeight } = layout;
    const moves: Record<string, [number, number]> = { ArrowLeft: [cellWidth, 0], ArrowRight: [-cellWidth, 0], ArrowUp: [0, cellHeight], ArrowDown: [0, -cellHeight] };
    if (event.key in moves) {
      event.preventDefault();
      focus.recenter();
      const [dx, dy] = moves[event.key];
      s.targetX = Math.round(s.targetX / cellWidth) * cellWidth + dx;
      s.targetY = Math.round(s.targetY / cellHeight) * cellHeight + dy;
    } else if (event.key === "Enter" && event.target === stage.current) {
      event.preventDefault();
      const tile = nearest();
      if (tile && tile.index >= 0) setAsking(games[tile.index]);
    }
  };

  return <div className="ga-dome ga-full-view">
    <div ref={stage} className="ga-dome-stage" tabIndex={0} role="region" aria-label={t("domeLabel", { n: games.length })} onKeyDown={keys}>
      <div className="ga-dome-scene" style={{ perspective: layout.perspective }}>
        {Array.from({ length: count }, (_, i) => {
          const tile = tiles.current[i] ?? (tiles.current[i] = emptyTile());
          return <button key={i} type="button" tabIndex={-1} className="ga-dome-tile"
            ref={node => { tile.root = node; }}
            style={{ width: layout.cardWidth, height: layout.cardHeight, marginLeft: -layout.cardWidth / 2, marginTop: -layout.cardHeight / 2 }}
            onClick={event => {
              // Un clic que terminó un arrastre no elige.
              if ((event.detail !== 0 && drag.state.current.moved) || tile.index < 0) return;
              setAsking(games[tile.index]);
            }}
            onContextMenu={event => { event.preventDefault(); if (tile.index >= 0) services.details(games[tile.index]); }}>
            <img ref={node => { tile.image = node; }} alt="" draggable={false} decoding="async"
              onError={event => { const next = tile.sources.shift(); if (next) event.currentTarget.src = next; }} />
            <span ref={node => { tile.name = node; }} className="ga-dome-name" />
            <span ref={node => { tile.shade = node; }} className="ga-dome-shade" aria-hidden="true" />
          </button>;
        })}
      </div>
    </div>
    {asking ? <BigPlayConfirm game={asking} onBack={() => setAsking(null)}
      onPlay={() => { const game = asking; setAsking(null); void services.play(game); }} /> : null}
  </div>;
}

/** Pone un juego en una baldosa, sin pasar por React. */
function show(tile: Tile, index: number, game: CatalogGame, sources: string[], label: string) {
  tile.index = index;
  tile.sources = sources.slice(1);
  if (tile.image) {
    if (sources[0]) tile.image.src = sources[0];
    else tile.image.removeAttribute("src");
  }
  if (tile.name) tile.name.textContent = game.name;
  tile.root?.setAttribute("aria-label", label);
}
