import "../components/ga/HiveHex";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import BigPlayConfirm from "../BigPlayConfirm";
import { gsap } from "../motion/gsap";
import { holdInterface } from "../motion/holdInterface";
import { useI18n } from "../i18n";
import { setScreenMenu, clearScreenMenu } from "../navigation/screenMenu";
import type { CatalogGame } from "../types";
import genreConcepts from "../genreConcepts.json";
import { genreIcon } from "../libraryGenres";
import { useCovers } from "./covers";
import { useEdgeColours } from "./edgeColours";
import { hiveKey, hiveMorph, hivePip, setHiveSoundOn } from "./hiveSound";
import { HIVE_ART, HIVE_LIGHT, MAX_PER_GENRE, SLOTS, gamesOfGenre, genreName, genresBySize, hiveMatches, setHiveArt, setHiveLight, setHiveSound, slotOfGame, useHiveArt, useHiveGameArt, useHiveLight, useHiveSound } from "./hive";
import GaInspector from "../components/ga/Inspector";
import { GaPropGroup, GaPropSelect, GaPropToggle } from "../components/ga/Props";
import HiveArtFields from "./HiveArtPicker";
import { Gamepad2, Hexagon, Image as ImageIcon } from "lucide-react";
import { GaEditToggle } from "../components/ga/EditToggle";
import { edgeColors } from "../CatalogSpotlight";
import "./library-hive.css";

/**
 * La colmena: una forma de navegar los juegos (vault/Colmena.md, Seba 2026-11-22; rehecha el 2026-12-06). Cada género de
 * la biblioteca es un hexágono, en espiral desde el centro y sin tope de cantidad. Al tocar uno, los demás géneros se
 * apagan y los hexágonos que rodean al tocado se vuelven sus juegos, con una transición; el tocado pasa a decir «Volver».
 * Al volver, la cámara se centra de nuevo en toda la colmena. Detrás va un degradé circular, más claro en el centro.
 */

/* La geometría, en unidades del dibujo: el hexágono es de punta arriba, así que los vecinos de izquierda y derecha
   comparten un lado vertical y las filas de arriba y abajo van corridas media celda (examples/colmena). */
/* Punta al costado (lado plano arriba): es como está dibujada la pieza de cada género, y la pieza manda. Los
   vecinos de arriba y abajo comparten un lado horizontal, y las columnas van corridas media celda. */
const S = 100;
const W = Math.sqrt(3) * S;
/**
 * Cuánto de su lugar ocupa el hexágono dibujado: el resto es el aire que lo separa del de al lado. Pegadas, las
 * imágenes se leían como una sola mancha (Seba, 2026-11-22).
 */
const FACE = 0.88;
/** Qué parte del ancho del hexágono ocupa el texto del género: a la altura de su último renglón el hexágono ya se angostó (los lados bajan en diagonal). */
const LABEL_SPAN = 0.6;
/** How far above the centre of the hexagon the genre symbol sits (fraction of its half size): over the name, where the old badges drew their glyph. */
const HIVE_SYMBOL_LIFT = 0.11;
/** How far the light of the background reaches from the active hexagon, in hexagons: there it has turned black. */
const LIGHT_REACH = 4.5;
/** Their glass: one hue per genre, so each hexagon has its own colour like the badges. */
const GLASS_HUES = [24, 190, 330, 205, 150, 270, 48, 8, 168, 290, 96, 225];
/** The first badges keep their colours: each genre concept that had one. */
const GLASS_OF: Record<string, number> = { rpg: 24, adventure: 190, action: 330, shooter: 205, strategy: 48, racing: 8, horror: 290, puzzle: 270, platformer: 96 };
const glassHue = (href: string) => { const id = href.split("/").pop()?.replace(".png", "") ?? ""; if (id in GLASS_OF) return GLASS_OF[id]; let sum = 0; for (const char of href) sum = (sum * 31 + char.charCodeAt(0)) >>> 0; return GLASS_HUES[sum % GLASS_HUES.length]; };
const centre = (q: number, r: number) => ({ x: 1.5 * S * q, y: W * (r + q / 2) });
const corners = (q: number, r: number, size = S * FACE) => {
  const c = centre(q, r);
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i);
    return `${(c.x + size * Math.cos(a)).toFixed(2)},${(c.y + size * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
};
const distance = (q: number, r: number) => (Math.abs(q) + Math.abs(q + r) + Math.abs(r)) / 2;

interface Cell { q: number; r: number }

/** The watermark: the picture of a game, as tall as the games (and this much of a hexagon more), seen through the free hexagons at the side (Seba, 2026-12-06). */
const MARK_MORE = .6;
/** How much of the picture goes under the games (the rest is beyond them): the wide one on a wide screen, the almost square one on a narrower one. */
const MARK_UNDER_WIDE = .3;
const MARK_UNDER_TALL = .25;
/** How far the picture is carried on past its right edge, in hexagon columns: the colour of that edge, fading out (as the store banner does). */
const MARK_EXTEND = 3;
/** The same at its left edge, under the games (hexagon columns). */
const MARK_EXTEND_LEFT = 3;
/** And above and below it (hexagon heights), so no edge of the picture is left hard. */
const MARK_EXTEND_V = 1.5;
/** Patches sampled along each edge of the picture: enough for the carried-on colour to meet the picture without a seam. */
const EDGE_STEPS = 24;
/** How many hexagons tall the screen shows at the closest zoom. */
const ZOOM_NEAR = 3.5;
/** The room the camera leaves around the hexagons: a little at the sides, and under them for the name of the one that is pointed at. */
const FRAME_AIR = S * .15;
const FRAME_BELOW = W * .25;

/**
 * How many rows tall the cluster is for `total` hexagons on a screen of `width` × `height`: first the biggest size the camera can draw
 * them (all of them inside), then the tallest column that does not make them noticeably smaller, so no place that is on the screen
 * is left empty at the side of the picture.
 */
function bestRows(total: number, width: number, height: number) {
  const scales: number[] = [];
  for (let rows = 2; rows <= 9; rows++) {
    const columns = Math.ceil(total / rows), across = (columns - 1) * 1.5 * S + 2 * S + 2 * FRAME_AIR, down = (rows - 1) * W + (columns > 1 ? W / 2 : 0) + W + 2 * FRAME_AIR + FRAME_BELOW;
    scales[rows] = Math.min(width / across, height / down);
  }
  const biggest = Math.max(...scales.slice(2));
  for (let rows = 9; rows >= 2; rows--) if (scales[rows] >= biggest * .8) return rows;
  return 4;
}
/**
 * The camera does not centre the games: it leaves them at the start of the view and keeps the rest (at least half as much again) free
 * at the other side, where the watermark shows. `free` is where the free part begins.
 */
function shifted(frame: { x: number; y: number; w: number; h: number }, aspect: number, side = true) {
  // The camera frames the hexagons, as always, never farther: it only takes the window's shape. With a side, the games sit a little
  // to the start instead of in the middle (what the window has to spare is not split in two); the image is just a detail beyond them.
  const w = Math.max(frame.w, frame.h * aspect), h = w / aspect, spare = w - frame.w;
  const left = side ? Math.min(spare / 2, w * .03) : spare / 2;
  return { x: frame.x - left, y: frame.y + frame.h / 2 - h / 2, w, h, free: frame.x + frame.w };
}
/**
 * The picture beside the games, by the shape of the window: on a very wide screen the landscape one of the store (capsule_616x353,
 * about 16:9), on a narrower one the almost square one (hero_capsule, 374 × 448). `ratio` is its width over its height.
 */
const LANDSCAPE_FROM = 2.1;
const heroOf = (game: CatalogGame | null, landscape: boolean) => (!game ? "" : game.app_id
  ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/${landscape ? "capsule_616x353" : "hero_capsule"}.jpg`
  : game.hero_image || "");

/** El anillo que cubre una cantidad de hexágonos (para saber hasta dónde llegan). */
const ringsOf = (count: number) => { let ring = 0; while (1 + 3 * ring * (ring + 1) < count) ring++; return ring; };

/**
 * The hexagons of a cluster around `origin` laid out in columns for a wide screen: the columns at the end (the side of the picture) are
 * complete, `rows` tall, and the other side is left as it ends, ragged, even a triangle. `rows` is what fits in the height of the screen (hive size). The hexagon of the origin is in the cluster (and comes first when `withOrigin`; if not, it is left out); the
 * rest come from the nearest to the farthest, so the first games are the ones around the genre.
 */
function wideCluster(origin: Cell, count: number, withOrigin: boolean, rows: number): Cell[] {
  const total = withOrigin ? count : count + 1, here = centre(origin.q, origin.r);
  const columns = Math.ceil(total / rows), last = origin.q + Math.floor(columns / 2), out: Cell[] = [];
  for (let column = 0; column < columns; column++) {
    const q = last - column, take = Math.min(rows, total - column * rows), list: (Cell & { d: number })[] = [];
    for (let r = origin.r - rows - Math.ceil(Math.abs(q - origin.q) / 2) - 2; r <= origin.r + rows + Math.ceil(Math.abs(q - origin.q) / 2) + 2; r++) list.push({ q, r, d: Math.abs(centre(q, r).y - here.y) });
    out.push(...list.sort((x, y) => x.d - y.d || x.r - y.r).slice(0, take).map(({ q, r }) => ({ q, r })));
  }
  const near = (cell: Cell) => { const p = centre(cell.q, cell.r); return Math.hypot(p.x - here.x, p.y - here.y); };
  const rest = out.filter(cell => !(cell.q === origin.q && cell.r === origin.r)).sort((x, y) => near(x) - near(y));
  return withOrigin ? [origin, ...rest] : rest;
}

/** El encuadre que entra todas esas celdas, con aire alrededor. */
function frameOf(cells: Cell[], air = S * 0.7, below = 0) {
  const xs = cells.map(cell => centre(cell.q, cell.r).x), ys = cells.map(cell => centre(cell.q, cell.r).y);
  const left = Math.min(...xs) - S - air, right = Math.max(...xs) + S + air;
  // Abajo se reserva lugar aparte: ahí va el nombre del juego, y sin eso quedaba cortado contra el borde del dibujo.
  const top = Math.min(...ys) - W / 2 - air, bottom = Math.max(...ys) + W / 2 + air + below;
  return { x: left, y: top, w: right - left, h: bottom - top };
}



/**
 * El símbolo de cada género (public/ga/colmena/generos). Los géneros vienen de la ficha de Steam, así que la clave
 * se normaliza: sin acentos, sin mayúsculas y sin lo que sobra. El que no tenga símbolo muestra solo su nombre.
 */
/** The names of the first badges and the concept whose symbol replaces them: all the pieces are now the same hexagon with a symbol over it. */
const SYMBOLS: Record<string, string> = {
  accion: "action", aventura: "adventure", carreras: "racing", disparos: "shooter", shooter: "shooter",
  estrategia: "strategy", terror: "horror", plataformas: "platformer", puzzle: "puzzle", puzles: "puzzle",
  rompecabezas: "puzzle", rpg: "rpg", "juegos de rol": "rpg", rol: "rpg",
};
const plainKey = (genre: string) => genre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
/** The genres that have only the plain white symbol (public/ga/generos, named by the genre concept): every spelling of the concept (Spanish, English, aliases) leads to it. */
const PLAIN_SYMBOLS: Record<string, string> = {};
for (const concept of genreConcepts.concepts) {
  const icon = genreIcon(concept.id);
  if (!icon) continue;
  for (const name of [concept.label, concept.canonical, ...concept.aliases]) PLAIN_SYMBOLS[plainKey(name)] ??= icon;
}
const symbolOf = (genre: string) => {
  const key = plainKey(genre);
  return PLAIN_SYMBOLS[key] ?? (SYMBOLS[key] ? `/ga/generos/${SYMBOLS[key]}.png` : "");
};

export interface LibraryHiveProps {
  /**
   * **Toda** la biblioteca, sin el filtro del buscador: el panal son los seis géneros de lo que el jugador tiene, y
   * si el buscador lo rehiciera con los resultados, buscar «Doom» dejaba un panal de un hexágono y el juego no
   * aparecía en ninguna parte (Seba, 2026-11-27).
   */
  games: readonly CatalogGame[];
  /** Lo que se escribió en el buscador de la barra. Acá no filtra: arma la lista de a dónde ir. */
  query?: string;
  history?: Record<number, number>;
  onSelect?: (game: CatalogGame) => void;
  onPlay?: (game: CatalogGame) => void | Promise<void>;
}



export default function LibraryHive({ games, query = "", history = {}, onSelect, onPlay }: LibraryHiveProps) {
  const { t } = useI18n();
  const genres = useMemo(() => genresBySize(games), [games]);
  const svg = useRef<SVGSVGElement>(null);
  // The shape of the window: the hexagons lie down to fill a wide screen (about 60% of its width) instead of making a flower.
  const aspect = useRef(16 / 9);
  const [wide, setWide] = useState(16 / 9);
  const [size, setSize] = useState({ w: 1600, h: 800 });
  useLayoutEffect(() => {
    const node = svg.current;
    if (!node) return;
    const read = () => { if (node.clientWidth && node.clientHeight && Math.abs(node.clientWidth / node.clientHeight - aspect.current) > .02) { aspect.current = node.clientWidth / node.clientHeight; setWide(aspect.current); } if (node.clientWidth && node.clientHeight) setSize(old => (old.w === node.clientWidth && old.h === node.clientHeight ? old : { w: node.clientWidth, h: node.clientHeight })); };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  const cells = useMemo(() => wideCluster({ q: 0, r: 0 }, genres.length, true, bestRows(genres.length, size.w, size.h)), [genres.length, size.w, size.h]);
  const [open, setOpen] = useState<number | null>(null);
  // The pencil: while it is on, a game's hexagon opens the choice of its picture instead of asking to play.
  const [editing, setEditing] = useState(false);
  // The part the pencil window is showing: the hive (`hive`), the games as a whole (`games`) or one game (`game:<id>`).
  const [part, setPart] = useState("hive");
  // El último género que se abrió: lo que el menú marca cuando no hay ninguno abierto.
  const [lastOpen, setLastOpen] = useState(0);
  // La pregunta antes de jugar.
  const [asking, setAsking] = useState<CatalogGame | null>(null);
  const [lit, setLit] = useState<CatalogGame | null>(null);
  /**
   * El juego al que llevó el buscador: entra a su hexágono aunque no estuviera entre los diez, y queda señalado
   * hasta que se escribe otra cosa. Es lo que hace que buscar sirva para encontrar y no para filtrar.
   */
  const [found, setFound] = useState<number | null>(null);
  const box = useRef({ x: 0, y: 0, w: 0, h: 0 });
  // Where the light is: the active hexagon; it moves with the camera.
  const glow = useRef({ x: 0, y: 0 });
  const glowAt = useRef<SVGRadialGradientElement>(null);

  const shown = open === null ? [] : gamesOfGenre(games, genres[open], history, MAX_PER_GENRE, found ?? undefined);
  const pickedGame = shown.find(game => `game:${game.id}` === part);
  // Lo que encontró el buscador y en qué hexágono se puede mostrar cada uno (hive.ts).
  const matches = useMemo(() => hiveMatches(games, query), [games, query]);
  const searching = query.trim().length >= 2;
  const marked = useMemo(() => shown.find(game => game.id === found) ?? null, [shown, found]);
  const named = lit ?? marked;
  /** Ir a un juego: se abre su hexágono, la cámara panea hasta ahí y el juego queda señalado con su nombre. */
  const goTo = (game: CatalogGame) => {
    const slot = slotOfGame(game, genres);
    if (slot === null) return;
    setFound(game.id);
    setOpen(slot);
  };
  // La imagen de cada juego (covers.ts: la más cuadrada que tenga) y el color de sus bordes, con el que se rellena
  // lo que queda alrededor.
  const art = useHiveArt();
  const sound = useHiveSound();
  const light = useHiveLight();
  useEffect(() => { setHiveSoundOn(sound); }, [sound]);
  // A genre turning into its games, and back: a soft blip for each hexagon that changes, in the order they appear.
  const was = useRef<number | null>(null);
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    const count = open === null ? 1 : Math.min(shown.length, 10);
    const timers = Array.from({ length: count }, (_, index) => window.setTimeout(() => hiveMorph(index), 250 + index * 55));
    return () => timers.forEach(window.clearTimeout);
  }, [open, shown.length]);
  const cover = useCovers(shown, art, useHiveGameArt());
  // Un logo es transparente: no tiene un color de borde con el que rellenar.
  const edges = useEdgeColours(shown.filter(game => !cover.isLogo(game)).map(cover));
  const fan = useMemo(() => (open === null || !cells[open] ? [] : wideCluster(cells[open], shown.length, false, bestRows(shown.length + 1, size.w, size.h))), [open, cells, shown.length, size.w, size.h]);

  // El relleno del panal: las celdas vacías alrededor de todos los géneros, hasta donde llega la luz (más allá todo es negro), para
  // que la superficie no se corte a los costados. Se vuelven transparentes a medida que se alejan del hexágono activo.
  const focus = open !== null && cells[open] ? cells[open] : { q: 0, r: 0 };
  const empties = useMemo(() => {
    const reach = ringsOf(genres.length) + 8, near = LIGHT_REACH * W * 1.25;
    const spots = cells.length ? cells.map(cell => centre(cell.q, cell.r)) : [centre(0, 0)];
    const out: Cell[] = [];
    for (let q = -reach; q <= reach; q++) for (let r = -reach; r <= reach; r++) {
      const p = centre(q, r);
      if (spots.some(spot => Math.hypot(p.x - spot.x, p.y - spot.y) <= near)) out.push({ q, r });
    }
    return out;
  }, [genres.length, cells]);
  const fade = (cell: Cell) => {
    const a = centre(cell.q, cell.r), b = centre(focus.q, focus.r);
    return Math.max(0, 1 - Math.hypot(a.x - b.x, a.y - b.y) / (LIGHT_REACH * W));
  };

  // The watermark: where it goes (the free part of the frame, six hexagons tall around the active one) and which hexagons let it through.
  // The picture appears when a game is pointed at (or found), and stays until the genre closes; it never moves the camera.
  const [hero, setHero] = useState<CatalogGame | null>(null);
  useEffect(() => { if (named) setHero(named); }, [named]);
  useEffect(() => { setHero(null); }, [open]);
  const heroUrl = open === null ? "" : heroOf(hero, wide >= LANDSCAPE_FROM);
  // The colours of the picture's right edge, to carry it on past its end.
  const [edge, setEdge] = useState<{ left: string[]; right: string[]; top: string[]; bottom: string[] } | null>(null);
  useEffect(() => {
    let live = true;
    setEdge(null);
    if (heroUrl) void edgeColors(heroUrl, .02, landscape ? 616 / 353 : .85, EDGE_STEPS).then(found => { if (live) setEdge(found ?? null); });
    return () => { live = false; };
  }, [heroUrl]);
  const landscape = wide >= LANDSCAPE_FROM;
  const mark = useMemo(() => {
    if (open === null || !cells[open]) return null;
    const used = [cells[open], ...fan], xs = used.map(cell => centre(cell.q, cell.r).x), ys = used.map(cell => centre(cell.q, cell.r).y);
    // Glued to the games: it starts at the last (complete) column of hexagons (a part of it, MARK_UNDER_*, is under the games and the rest beyond them), a squarish picture six hexagons tall around the middle
    // of the cluster; it only shows through the free hexagons.
    const span = Math.max(...ys) - Math.min(...ys), height = span + W * (1 + MARK_MORE), mid = (Math.min(...ys) + Math.max(...ys)) / 2, across = height * (landscape ? 616 / 353 : .85), x0 = Math.max(...xs) + S * FACE - across * (landscape ? MARK_UNDER_WIDE : MARK_UNDER_TALL), x1 = x0 + across;
    const hexes: Cell[] = [];
    for (let q = Math.floor((x0 - MARK_EXTEND_LEFT * 1.5 * S) / (1.5 * S)) - 1; q <= Math.ceil((x1 + MARK_EXTEND * 1.5 * S) / (1.5 * S)) + 1; q++) {
      for (let r = Math.floor((mid - height / 2) / W - q / 2 - MARK_EXTEND_V) - 1; r <= Math.ceil((mid + height / 2) / W - q / 2 + MARK_EXTEND_V) + 1; r++) {
        const c = centre(q, r);
        if (c.x + S * FACE > x0 - MARK_EXTEND_LEFT * 1.5 * S && c.x - S * FACE < x1 + MARK_EXTEND * 1.5 * S && c.y + W / 2 > mid - height / 2 - MARK_EXTEND_V * W && c.y - W / 2 < mid + height / 2 + MARK_EXTEND_V * W && !used.some(cell => cell.q === q && cell.r === r)) hexes.push({ q, r });
      }
    }
    return { x: x0, y: mid - height / 2, w: x1 - x0, h: height, hexes, ext: MARK_EXTEND * 1.5 * S, extLeft: MARK_EXTEND_LEFT * 1.5 * S, extV: MARK_EXTEND_V * W };
  }, [open, cells, fan, landscape]);

  /** La cámara: se interpola el encuadre, no la matriz ya resuelta, así el paneo y el acercamiento son uno solo. */
  /** The light follows the active hexagon and reaches black at 4 hexagons and a half, or at the edge of what the camera shows if that is closer, so it is never cut. */
  const shine = () => {
    const el = glowAt.current;
    if (!el) return;
    const view = box.current, slack = view.h / 2 - Math.abs(glow.current.y - (view.y + view.h / 2));
    el.setAttribute("cx", String(glow.current.x)); el.setAttribute("cy", String(glow.current.y));
    el.setAttribute("r", String(Math.max(W, Math.min(LIGHT_REACH * W, slack || LIGHT_REACH * W))));
  };
  // The player's own zoom and pan over the camera (wheel and drag); the camera itself still frames the hexagons.
  const user = useRef({ k: 1, x: 0, y: 0 });
  const place = () => {
    const base = box.current, { k, x, y } = user.current, w = base.w / k, h = base.h / k;
    svg.current?.setAttribute("viewBox", `${base.x + base.w / 2 + x - w / 2} ${base.y + base.h / 2 + y - h / 2} ${w} ${h}`);
  };
  const aim = (targets: Cell[], instant = false, air?: number, below = 0, done?: () => void) => {
    const lit = centre(focus.q, focus.r);
    if (instant) glow.current = { x: lit.x, y: lit.y }; else gsap.to(glow.current, { x: lit.x, y: lit.y, duration: .8, ease: "power3.inOut", onUpdate: shine });
    const next = shifted(frameOf(targets.length ? targets : [{ q: 0, r: 0 }], air, below), aspect.current, open !== null);
    const paint = () => { place(); shine(); };
    if (instant) { box.current = next; paint(); done?.(); return; }
    gsap.to(box.current, { ...next, duration: .8, ease: "power3.inOut", onUpdate: paint, onComplete: done, onInterrupt: done });
  };
  // Cerrada: la cámara abarca toda la colmena y queda en su centro. Abierta: el género tocado y sus juegos.
  useLayoutEffect(() => { aim(cells, true, FRAME_AIR); }, []);

  /** Los nombres largos («Acceso anticipado», «Cartas y tablero») se achican hasta entrar en el hexágono: a lo ancho,. */
  useLayoutEffect(() => {
    const fit = () => svg.current?.querySelectorAll<HTMLElement>(".ga-hive-title").forEach(title => {
      title.style.fontSize = "";
      let size = parseFloat(getComputedStyle(title).fontSize);
      while (size > 8 && title.scrollWidth > title.clientWidth + 1) {
        size -= 0.5;
        title.style.fontSize = `${size}px`;
      }
    });
    fit();
    // La letra del título se baja recién al usarla: se mide de nuevo cuando llega, o el ancho de antes (con otra letra) engaña.
    void document.fonts?.ready.then(fit);
    document.fonts?.addEventListener("loadingdone", fit);
    return () => document.fonts?.removeEventListener("loadingdone", fit);
  }, [genres, open, t]);
  // Zoom with the wheel (towards the pointer) and pan by dragging; opening or closing a genre brings the camera back to the hexagons.
  const dragged = useRef(false);
  useEffect(() => { user.current = { k: 1, x: 0, y: 0 }; place(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const node = svg.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = node.getBoundingClientRect(), base = box.current, now = user.current;
      const w = base.w / now.k, h = base.h / now.k, vx = base.x + base.w / 2 + now.x - w / 2, vy = base.y + base.h / 2 + now.y - h / 2;
      const px = vx + (event.clientX - rect.left) / rect.width * w, py = vy + (event.clientY - rect.top) / rect.height * h;
      // Near: no closer than ZOOM_NEAR hexagons of height on screen. Far: the grid with half a hexagon above and below.
      const near = Math.max(1, base.h / (ZOOM_NEAR * W)), far = Math.min(1, base.h / (base.h + W));
      const k = Math.min(near, Math.max(far, now.k * Math.exp(-event.deltaY * .0015))), nw = base.w / k, nh = base.h / k;
      const nx = px - (px - vx) * (nw / w), ny = py - (py - vy) * (nh / h);
      user.current = { k, x: nx + nw / 2 - (base.x + base.w / 2), y: ny + nh / 2 - (base.y + base.h / 2) };
      place();
    };
    let from: { x: number; y: number; ux: number; uy: number; id: number } | null = null;
    const down = (event: PointerEvent) => { if (event.button === 0) from = { x: event.clientX, y: event.clientY, ux: user.current.x, uy: user.current.y, id: event.pointerId }; };
    const move = (event: PointerEvent) => {
      if (!from) return;
      const dx = event.clientX - from.x, dy = event.clientY - from.y;
      if (!dragged.current && Math.hypot(dx, dy) < 6) return;
      if (!dragged.current) { dragged.current = true; node.setPointerCapture(from.id); }
      const rect = node.getBoundingClientRect(), base = box.current, k = user.current.k;
      user.current = { k, x: from.ux - dx / rect.width * base.w / k, y: from.uy - dy / rect.height * base.h / k };
      place();
    };
    const up = () => { from = null; window.setTimeout(() => { dragged.current = false; }, 0); };
    node.addEventListener("wheel", onWheel, { passive: false });
    node.addEventListener("pointerdown", down); node.addEventListener("pointermove", move); node.addEventListener("pointerup", up); node.addEventListener("pointercancel", up);
    return () => { node.removeEventListener("wheel", onWheel); node.removeEventListener("pointerdown", down); node.removeEventListener("pointermove", move); node.removeEventListener("pointerup", up); node.removeEventListener("pointercancel", up); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Opening or closing a genre holds the interface until the camera lands (Seba, 2026-12-15); a resize does not.
  const openBefore = useRef(open);
  useEffect(() => {
    const release = openBefore.current !== open ? holdInterface() : undefined;
    openBefore.current = open;
    if (open === null || !cells[open]) aim(cells, false, FRAME_AIR, 0, release);
    else aim([cells[open], ...fan], false, FRAME_AIR, FRAME_BELOW, release);
  }, [open, fan, cells, wide]);

  // Vista inmersiva: mientras la colmena está puesta, la barra de la grilla se queda con la búsqueda y el selector
  // de vista nada más (library-hive.css).
  useEffect(() => {
    document.body.classList.add("ga-hive-on");
    return () => document.body.classList.remove("ga-hive-on");
  }, []);

  useEffect(() => { if (open !== null) setLastOpen(open); }, [open]);
  // Al cambiar lo que se busca, lo señalado deja de tener sentido.
  useEffect(() => { setFound(null); }, [query]);
  // Viajar al juego solo sirve con uno: si el buscador deja exactamente uno, se abre su género y queda señalado.
  const sole = searching && matches.length === 1 ? matches[0] : null;
  const goToRef = useRef(goTo); goToRef.current = goTo;
  useEffect(() => { if (sole) goToRef.current(sole); }, [sole?.id, query]); // eslint-disable-line react-hooks/exhaustive-deps

  // Escape vuelve al centro, como tocar el centro.
  useEffect(() => {
    if (open === null) return;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(null); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  /**
   * El menú de la tecla del marco se llena con esta vista (§3d): los seis géneros y, al final, personalizar. La
   * tecla sigue haciendo lo mismo de siempre; lo único que cambia son los ítems.
   */
  useEffect(() => {
    setScreenMenu({
      // Siempre hay uno marcado, por definición del menú: con el abanico cerrado queda el último que se abrió
      // (Seba, 2026-11-27). «Personalizar» no se marca nunca: es una acción, no un lugar.
      items: [...genres.map((genre, slot) => ({ id: String(slot), text: genre ? genreName(genre) : t("hiveNoGenre"), current: (open ?? lastOpen) === slot })),
        { id: "tune", text: t("hiveCustomise") }],
      pick: id => { if (id === "tune") setEditing(true); else setOpen(Number(id)); },
    });
    return clearScreenMenu;
  }, [genres, open, lastOpen, t]);

  /** El texto del que no tiene símbolo: va al medio de la celda. */
  const hubLabel = (body: React.ReactNode, cell: Cell = { q: 0, r: 0 }) => {
    const c = centre(cell.q, cell.r);
    return <foreignObject x={c.x - S} y={c.y - W * .25} width={2 * S} height={W * .5}>
      <div className="ga-hive-label">{body}</div>
    </foreignObject>;
  };

  /** El texto de una celda. Va en HTML y no en `<text>`: el SVG no parte renglones ni recorta, y «Horizon Forbidden
   *  West» se salía del hexágono. */
  const label = (cell: Cell, body: React.ReactNode) => {
    const c = centre(cell.q, cell.r);
    return <foreignObject x={c.x - S * LABEL_SPAN} y={c.y + W * .06} width={2 * S * LABEL_SPAN} height={W * .3}>
      <div className="ga-hive-label">{body}</div>
    </foreignObject>;
  };

  /**
   * Lo que recibe el clic y el foco es un botón de HTML con forma de hexágono, no el grupo del SVG. Chromium le
   * dibuja a los elementos del SVG su propio anillo de foco —un rectángulo— y ahí `outline: none` no lo apaga; en
   * un botón sí, y además el recorte hace que el área sensible siga la forma del hexágono y no le robe los clics
   * al de al lado (Seba, 2026-11-22).
   */
  const hit = (cell: Cell, label: string, onClick: () => void, watch?: { enter: () => void; leave: () => void }) => {
    const c = centre(cell.q, cell.r);
    return <foreignObject className="ga-hive-hit" x={c.x - S * FACE} y={c.y - W / 2 * FACE} width={2 * S * FACE} height={W * FACE}>
      <button type="button" aria-label={label} title={label} onClick={() => { hivePip(); onClick(); }}
        onMouseEnter={() => { hiveKey(cell.q, cell.r); watch?.enter(); }} onMouseLeave={watch?.leave} onFocus={watch?.enter} onBlur={watch?.leave} />
    </foreignObject>;
  };

  /** The one hexagon of the hive (<ga-hive-hex>): the hub, a genre and a game are this piece, with what it shows given as parameters. */
  const piece = (cell: Cell, props: Record<string, string | number | undefined>) => {
    const c = centre(cell.q, cell.r);
    return <foreignObject className="ga-hive-piece" x={c.x - S * FACE} y={c.y - W / 2 * FACE} width={2 * S * FACE} height={W * FACE}>
      <ga-hive-hex {...props} />
    </foreignObject>;
  };

  const hex = (cell: Cell, className: string, body: React.ReactNode, onClick?: () => void, label?: string, props: Record<string, string | number | undefined> = {}) =>
    <g className={className}>
      {piece(cell, props)}
      {body}
      {onClick && label ? hit(cell, label, onClick) : null}
    </g>;

  /** The picture carried on past its four edges: the colour of each edge, fading out away from the picture. */
  const extension = mark && edge ? <>
    <rect className="ga-hive-mark-ext" x={mark.x + mark.w - 1} y={mark.y} width={mark.ext + 1} height={mark.h} fill="url(#ga-hive-ext-colour)" mask="url(#ga-hive-ext-fade)" />
    <rect className="ga-hive-mark-ext" x={mark.x - mark.extLeft} y={mark.y} width={mark.extLeft + 1} height={mark.h} fill="url(#ga-hive-ext-colour-left)" mask="url(#ga-hive-ext-fade-left)" />
    <g mask="url(#ga-hive-ext-across-mask)">
      <rect className="ga-hive-mark-ext" x={mark.x - mark.extLeft} y={mark.y - mark.extV} width={mark.extLeft + mark.w + mark.ext} height={mark.extV + 1} fill="url(#ga-hive-ext-colour-top)" mask="url(#ga-hive-ext-fade-up)" />
      <rect className="ga-hive-mark-ext" x={mark.x - mark.extLeft} y={mark.y + mark.h - 1} width={mark.extLeft + mark.w + mark.ext} height={mark.extV + 1} fill="url(#ga-hive-ext-colour-bottom)" mask="url(#ga-hive-ext-fade-down)" />
    </g>
  </> : null;

  // El panal se mira en ángulo, como una mesa: la perspectiva va en el escenario y la inclinación en el tablero,
  // así la cámara (el viewBox) sigue siendo un paneo plano y las dos cosas no se pelean (Seba, 2026-11-22).
  return <div className="ga-hive ga-full-view" data-light={light} data-editing={editing || undefined}>
    <div className="ga-hive-stage">
    <svg ref={svg} className="ga-hive-board" role="group" aria-label={t("hiveAria")} onClickCapture={event => { if (dragged.current) { event.stopPropagation(); event.preventDefault(); } }}>
      <defs>
        {/* La luz de atrás: del color en el centro a negro a los cuatro hexágonos y medio. */}
        <radialGradient id="ga-hive-light" ref={glowAt} gradientUnits="userSpaceOnUse" r={LIGHT_REACH * W}>
          <stop className="ga-hive-light-centre" offset="0" /><stop className="ga-hive-light-mid" offset=".45" /><stop className="ga-hive-light-edge" offset="1" />
        </radialGradient>
        {/* El halo del título: un óvalo que se apaga hacia afuera. En unidades de la propia caja, así una sola
            máscara sirve para todos. El desenfoque y el humo van adentro de ella, y por eso no tienen borde. */}
        <radialGradient id="ga-hive-fog-fade" cx="50%" cy="50%" r="50%">
          <stop className="ga-hive-fog-in" offset="38%" />
          <stop className="ga-hive-fog-out" offset="100%" />
        </radialGradient>
        {mark && edge ? <>
          <linearGradient id="ga-hive-ext-colour" x1="0" y1="0" x2="0" y2="1">{edge.right.map((colour, index) => <stop key={index} offset={index / (edge.right.length - 1)} stopColor={colour} />)}</linearGradient>
          <linearGradient id="ga-hive-ext-colour-left" x1="0" y1="0" x2="0" y2="1">{edge.left.map((colour, index) => <stop key={index} offset={index / (edge.left.length - 1)} stopColor={colour} />)}</linearGradient>
          <linearGradient id="ga-hive-ext-in" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#000" /><stop offset="1" stopColor="#fff" /></linearGradient>
          <mask id="ga-hive-ext-fade-left" maskUnits="userSpaceOnUse" x={mark.x - mark.extLeft} y={mark.y} width={mark.extLeft} height={mark.h}><rect x={mark.x - mark.extLeft} y={mark.y} width={mark.extLeft} height={mark.h} fill="url(#ga-hive-ext-in)" /></mask>
          <linearGradient id="ga-hive-ext-out" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#000" /></linearGradient>
          <mask id="ga-hive-ext-fade" maskUnits="userSpaceOnUse" x={mark.x + mark.w} y={mark.y} width={mark.ext} height={mark.h}><rect x={mark.x + mark.w} y={mark.y} width={mark.ext} height={mark.h} fill="url(#ga-hive-ext-out)" /></mask>
          {/* Above and below: the colours of the top and bottom edges (the first and last one carry on to the corners), fading upwards and downwards, and across at the two ends. */}
          <linearGradient id="ga-hive-ext-colour-top" gradientUnits="userSpaceOnUse" x1={mark.x} y1="0" x2={mark.x + mark.w} y2="0">{edge.top.map((colour, index) => <stop key={index} offset={index / (edge.top.length - 1)} stopColor={colour} />)}</linearGradient>
          <linearGradient id="ga-hive-ext-colour-bottom" gradientUnits="userSpaceOnUse" x1={mark.x} y1="0" x2={mark.x + mark.w} y2="0">{edge.bottom.map((colour, index) => <stop key={index} offset={index / (edge.bottom.length - 1)} stopColor={colour} />)}</linearGradient>
          <linearGradient id="ga-hive-ext-across" gradientUnits="userSpaceOnUse" x1={mark.x - mark.extLeft} y1="0" x2={mark.x + mark.w + mark.ext} y2="0">
            <stop offset="0" stopColor="#000" /><stop offset={mark.extLeft / (mark.extLeft + mark.w + mark.ext)} stopColor="#fff" /><stop offset={(mark.extLeft + mark.w) / (mark.extLeft + mark.w + mark.ext)} stopColor="#fff" /><stop offset="1" stopColor="#000" />
          </linearGradient>
          <mask id="ga-hive-ext-across-mask" maskUnits="userSpaceOnUse" x={mark.x - mark.extLeft} y={mark.y - mark.extV} width={mark.extLeft + mark.w + mark.ext} height={mark.h + mark.extV * 2}><rect x={mark.x - mark.extLeft} y={mark.y - mark.extV} width={mark.extLeft + mark.w + mark.ext} height={mark.h + mark.extV * 2} fill="url(#ga-hive-ext-across)" /></mask>
          <linearGradient id="ga-hive-ext-up" gradientUnits="userSpaceOnUse" x1="0" y1={mark.y - mark.extV} x2="0" y2={mark.y}><stop offset="0" stopColor="#000" /><stop offset="1" stopColor="#fff" /></linearGradient>
          <mask id="ga-hive-ext-fade-up" maskUnits="userSpaceOnUse" x={mark.x - mark.extLeft} y={mark.y - mark.extV} width={mark.extLeft + mark.w + mark.ext} height={mark.extV}><rect x={mark.x - mark.extLeft} y={mark.y - mark.extV} width={mark.extLeft + mark.w + mark.ext} height={mark.extV} fill="url(#ga-hive-ext-up)" /></mask>
          <linearGradient id="ga-hive-ext-down" gradientUnits="userSpaceOnUse" x1="0" y1={mark.y + mark.h} x2="0" y2={mark.y + mark.h + mark.extV}><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#000" /></linearGradient>
          <mask id="ga-hive-ext-fade-down" maskUnits="userSpaceOnUse" x={mark.x - mark.extLeft} y={mark.y + mark.h} width={mark.extLeft + mark.w + mark.ext} height={mark.extV}><rect x={mark.x - mark.extLeft} y={mark.y + mark.h} width={mark.extLeft + mark.w + mark.ext} height={mark.extV} fill="url(#ga-hive-ext-down)" /></mask>
        </> : null}
        {mark ? <>
          <linearGradient id="ga-hive-colour-ramp" gradientUnits="userSpaceOnUse" x1={mark.x} y1="0" x2={mark.x + mark.w} y2="0"><stop offset="0" stopColor="#000" /><stop offset="1" stopColor="#fff" /></linearGradient>
          <mask id="ga-hive-colour-in" maskUnits="userSpaceOnUse" x={mark.x} y={mark.y} width={mark.w} height={mark.h}><rect x={mark.x} y={mark.y} width={mark.w} height={mark.h} fill="url(#ga-hive-colour-ramp)" /></mask>
        </> : null}
        <mask id="ga-hive-mark-mask" maskUnits="userSpaceOnUse" x={-20000} y={-20000} width={40000} height={40000}>
          {mark?.hexes.map(cell => <polygon key={`${cell.q}:${cell.r}`} points={corners(cell.q, cell.r, S * FACE * .96)} fill="#fff" />)}
        </mask>
        <mask id="ga-hive-fog" maskContentUnits="objectBoundingBox">
          <ellipse cx=".5" cy=".5" rx=".5" ry=".5" fill="url(#ga-hive-fog-fade)" />
        </mask>
      </defs>
      <rect className="ga-hive-light" x="-20000" y="-20000" width="40000" height="40000" fill="url(#ga-hive-light)" />
      {mark && heroUrl ? <g key={`bg${heroUrl}`} className="ga-hive-mark-bg"><image href={heroUrl} x={mark.x} y={mark.y} width={mark.w} height={mark.h} preserveAspectRatio="xMidYMid slice" />{extension}</g> : null}
      {empties.map(cell => <g key={`${cell.q}:${cell.r}`} className="ga-hive-empty" style={{ opacity: fade(cell) }}>{piece(cell, { off: "" })}</g>)}
      {mark ? <>
        {mark.hexes.filter(cell => !empties.some(other => other.q === cell.q && other.r === cell.r)).map(cell => <g key={`m${cell.q}:${cell.r}`} className="ga-hive-empty ga-hive-free">{piece(cell, { off: "" })}</g>)}
        {heroUrl ? <g key={heroUrl} className="ga-hive-mark" mask="url(#ga-hive-mark-mask)"><image href={heroUrl} x={mark.x} y={mark.y} width={mark.w} height={mark.h} preserveAspectRatio="xMidYMid slice" /><image className="ga-hive-mark-colour" mask="url(#ga-hive-colour-in)" href={heroUrl} x={mark.x} y={mark.y} width={mark.w} height={mark.h} preserveAspectRatio="xMidYMid slice" />{extension}</g> : null}
        {heroUrl ? mark.hexes.map(cell => <g key={`g${cell.q}:${cell.r}`} className="ga-hive-glass">{piece(cell, { off: "", clear: "" })}</g>) : null}
      </> : null}

      {/* Los géneros: todos los que hay, en espiral. El que se abrió dice «Volver» en lugar de su símbolo; los demás se apagan. */}
      {genres.map((genre, index) => {
        const cell = cells[index];
        if (!cell) return null;
        const isOpen = open === index, away = open !== null && !isOpen;
        const name = genre ? genreName(genre) : t("hiveNoGenre");
        return <g key={genre || "none"} className={`ga-hive-genre${isOpen ? " is-open" : ""}${away ? " is-away" : ""}`}
          style={{ "--ga-hive-away": String(distance(cell.q - (open === null ? 0 : cells[open].q), cell.r - (open === null ? 0 : cells[open].r))) } as React.CSSProperties}>
          {hex(cell, "ga-hive-cell", isOpen
            ? hubLabel(<><span className="ga-hive-title">{name}</span><span className="ga-hive-back">{"\u2190 "}{t("hiveBack")}</span></>, cell)
            : label(cell, <span className="ga-hive-title">{name}</span>),
          () => setOpen(isOpen ? null : index), isOpen ? t("hiveBack") : name,
          isOpen ? { hue: glassHue(symbolOf(genre) || genre || "none") }
            : symbolOf(genre) ? { hue: glassHue(symbolOf(genre)), symbol: symbolOf(genre), lift: HIVE_SYMBOL_LIFT } : { hue: glassHue(genre || "none") })}
        </g>;
      })}

      {/* Los juegos del género abierto, cada uno con su imagen. */}
      {shown.map((game, index) => {
        const cell = fan[index];
        if (!cell) return null;
        const c = centre(cell.q, cell.r);
        return <g key={game.id} data-picked={(editing && part === `game:${game.id}`) || undefined} className={`ga-hive-game${game.id === found ? " is-found" : ""}`} style={{ "--ga-hive-i": String(index) } as React.CSSProperties}>
          {piece(cell, { art: cover(game) || undefined, fit: cover.isLogo(game) ? "logo" : undefined, shape: cover.shape(game) ? (({ x, y, w, h, width, height, lum }) => [x, y, w, h, width, height, Math.round(lum)].join(","))(cover.shape(game)!) : undefined, aspect: cover(game) ? cover.aspect(game) : undefined,
            tint: open === null ? undefined : glassHue(symbolOf(genres[open]) || genres[open] || "none"), left: edges.get(cover(game))?.left, right: edges.get(cover(game))?.right })}
          {hit(cell, game.name, () => (editing ? setPart(`game:${game.id}`) : setAsking(game)), { enter: () => setLit(game), leave: () => setLit(was => (was === game ? null : was)) })}
        </g>;
      })}

      {/* El nombre, al final de todo: así queda encima de los demás hexágonos y no atrás. Va **debajo** del suyo,
          no encima: muchas carátulas ya traen su título dibujado y otro arriba competía con él. Acá es información,
          no composición (Seba, 2026-11-22). */}
      {named && fan[shown.indexOf(named)] ? (() => {
        const cell = fan[shown.indexOf(named)];
        const c = centre(cell.q, cell.r);
        return <g className="ga-hive-caption">
          <g mask="url(#ga-hive-fog)">
            <rect className="ga-hive-fog-ink" x={c.x - S * 1.3} y={c.y + W * .4} width={2.6 * S} height={W * .54} />
          </g>
          <foreignObject x={c.x - S * 1.3} y={c.y + W * .5} width={2.6 * S} height={W * .4}>
            <div className="ga-hive-name"><span>{named.name}</span></div>
          </foreignObject>
        </g>;
      })() : null}
    </svg>
    </div>

    {/* El buscador de la barra no filtra el panal: muestra a dónde ir. Cada resultado dice en qué hexágono está y
        lleva hasta él; el que no entra en ninguno de los seis géneros queda listado y apagado, porque mentirle al
        jugador con un botón que no lleva a ningún lado es peor (Seba, 2026-11-27). */}
    {searching && !sole ? <aside className="ga-hive-find" role="status">
      <p className="ga-hive-find-head">{t(matches.length ? "hiveFindMany" : "hiveFindNone")}</p>
    </aside> : null}

    {/* «Personalizar»: el lápiz de siempre, al costado del camino de la cabecera (components/ga/EditToggle.tsx). */}
    <GaEditToggle editing={editing} hint={t("hiveEditHint")} onToggle={() => { setPart("hive"); setEditing(on => !on); }} />

    {/* Un clic pregunta antes de jugar, igual que en Big Picture: es la misma pieza. */}
    {asking ? <BigPlayConfirm game={asking} onBack={() => setAsking(null)}
      onPlay={() => { const game = asking; setAsking(null); if (onPlay) void onPlay(game); else onSelect?.(game); }} /> : null}

    {editing ? <GaInspector id="hive-tune" selected={pickedGame || part === "games" ? part : "hive"} onSelect={setPart} onClose={() => setEditing(false)}
      nodes={[{ id: "hive", label: t("hivePart"), icon: <Hexagon size={14} aria-hidden="true" />, children: [{
        id: "games", label: t("hivePartGames"), icon: <Gamepad2 size={14} aria-hidden="true" />,
        children: shown.map(game => ({ id: `game:${game.id}`, label: game.name, icon: <ImageIcon size={14} aria-hidden="true" /> })),
      }] }]}>
      {pickedGame ? <HiveArtFields key={pickedGame.id} game={pickedGame} />
        : part === "games" ? <GaPropGroup key="games" title={t("hivePartGames")}>
          <GaPropSelect label={t("hiveArt")} value={art} options={HIVE_ART.map(option => ({ value: option, label: t(option === "logo" ? "hiveArtLogo" : "hiveArtCover") }))} onChange={setHiveArt} />
          <p className="ga-hint">{t("hiveEditNote")}</p>
        </GaPropGroup>
        : <GaPropGroup key="hive" title={t("hivePart")}>
          <GaPropSelect label={t("hiveLight")} value={light} options={HIVE_LIGHT.map(option => ({ value: option, label: t(option === "cyan" ? "hiveLightCyan" : "hiveLightGreen") }))} onChange={setHiveLight} />
          <GaPropToggle label={t("hiveSound")} checked={sound} onChange={setHiveSound} />
          <p className="ga-hint">{t("hiveCustomiseHint", { max: MAX_PER_GENRE })}</p>
        </GaPropGroup>}
    </GaInspector> : null}
  </div>;
}
