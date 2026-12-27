import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { artLook, type SlantArtEdit } from "../../components/ga/slantArt";
import type { CatalogGame } from "../../types";
import { waitForCssAnimations } from "../../motion/cssAnimations";
import JukeboxCubes from "./JukeboxCubes";
import { frame } from "./jukeboxFraming";
import { backdropsOf, corsOf, describe, pictures } from "./jukeboxLoad";
import { SETTLE_MS } from "./jukeboxMath";

/** Con el fondo ya precargado no hay nada que esperar: alcanza con que el dial deje de girar. */
const READY_MS = 450;

/**
 * El fondo grande: la imagen del juego elegido —la que le puso el jugador, si le puso una—. Apenas se pasa a otro juego,
 * la imagen vieja se apaga en un fondo de espera del color del género: nunca queda un juego bajo el logo de otro. La
 * nueva entra con el efecto elegido apenas el dial se queda quieto; si todavía no estaba precargada, espera un poco más. Cada imagen se
 * encuadra según dónde tiene su motivo, para que quede en la parte despejada de la pantalla. Con el lápiz, el jugador
 * puede correrla, agrandarla o cambiarla por otra (`editOf`).
 */
export default function JukeboxBackdrop({ game, pictureOf, editOf, effect, hold, onOpened }: { game: CatalogGame; pictureOf: (game: CatalogGame) => string | undefined; editOf: (game: CatalogGame) => SlantArtEdit | undefined; effect: string;
  /** Al abrir la rocola la imagen espera su turno (useJukeboxOpening): llega, pero no se abre todavía. */
  hold?: boolean; onOpened?: () => void }) {
  const [loaded, setLoaded] = useState("");
  const [waved, setWaved] = useState("");
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const probe = useRef<HTMLSpanElement>(null);
  const backdrop = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const box = probe.current;
    if (!box) return;
    const measure = () => setStage(was => was.width === box.clientWidth && was.height === box.clientHeight ? was : { width: box.clientWidth, height: box.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
    // Una sola vez: medir después de cada dibujo podía encadenarse sin fin si el tamaño bailaba un píxel.
  }, []);
  const [shown, setShown] = useState(game);
  const [failed, setFailed] = useState<readonly string[]>([]);
  useEffect(() => {
    if (game.id === shown.id) return;
    const first = editOf(game)?.src ?? pictureOf(game) ?? backdropsOf(game)[0];
    const timer = setTimeout(() => setShown(game), first && pictures.has(first) ? READY_MS : SETTLE_MS);
    return () => clearTimeout(timer);
  }, [game, shown.id]);
  const leaving = game.id !== shown.id;
  const edit = editOf(shown);
  const source = [edit?.src, pictureOf(shown), ...backdropsOf(shown)].find((item): item is string => Boolean(item) && !failed.includes(item!));
  const ready = Boolean(source) && loaded === source && !hold;
  const take = `${source} ${effect}`;
  const waving = ready && !leaving && effect === "cubes" && waved !== take;
  useEffect(() => {
    if (hold || leaving || !onOpened || (source && (!ready || waving))) return;
    const image = backdrop.current;
    let alive = true;
    const finished = image ? waitForCssAnimations(image) : Promise.resolve();
    void finished.then(() => { if (alive) onOpened(); });
    return () => { alive = false; };
  }, [hold, leaving, onOpened, source, ready, waving, effect]);
  const framing = source ? frame(pictures.get(source), stage.width, stage.height) : undefined;
  // El corrimiento del jugador se suma al encuadre automático.
  const placed: CSSProperties = { ...framing, ...edit ? { translate: `${edit.dx / 100 * stage.width}px ${edit.dy / 100 * stage.height}px`, scale: String(edit.zoom), ...artLook(edit) } : {} };
  // El círculo tiene su centro en el del dial (la esquina de abajo a la izquierda de la rocola, fuera de la ventana de
  // la imagen) y nace ya del tamaño del dial: si empezara de cero, la mitad del recorrido pasaría tapada por él. Llega
  // justo hasta la esquina opuesta, para que no sobre recorrido fuera de la pantalla.
  const reach = Math.ceil(Math.hypot(stage.width * 1.1, stage.height * 1.23));
  const circle = { "--ga-juke-cx": `calc(var(--ga-juke-left) * -1 - ${framing?.left ?? 0}px)`, "--ga-juke-reach": `${reach}px` } as CSSProperties;
  const arrived = async (image: HTMLImageElement, from: string) => {
    await describe(image, from);
    if (backdrop.current === image) setLoaded(from);
  };
  return <>
  {/* La misma imagen agrandada hasta los bordes de la rocola y difuminada, por detrás: donde la nítida se desvanece
      (a la izquierda y abajo) se ve su color y no un fondo oscuro. */}
  {source ? <img key={`glow ${source}`} className="ga-juke-glow" data-ready={ready || undefined} data-leaving={leaving || undefined} crossOrigin={corsOf(source)} src={source} alt="" draggable={false} aria-hidden="true" /> : null}
  <div className="ga-juke-window ga-juke-scene">
    <span ref={probe} className="ga-juke-probe" aria-hidden="true" />
    <span className="ga-juke-wait" aria-hidden="true" />
    {source ? <img key={take} ref={backdrop} className="ga-juke-back" data-ready={(ready && !waving) || undefined} data-leaving={leaving || undefined} crossOrigin={corsOf(source)} src={source} alt="" draggable={false} style={{ ...placed, ...circle }}
      onLoad={event => void arrived(event.currentTarget, source)} onError={() => setFailed(was => [...was, source])} /> : null}
    {source && waving ? <JukeboxCubes key={`wave ${take}`} source={source} style={placed} onDone={() => setWaved(take)} /> : null}
  </div>
  {/* El filo de luz que va abriendo la imagen: fuera de la ventana, así se lo ve salir desde abajo de todo. */}
  {effect === "circle" && ready && !leaving ? <span key={`ring ${take}`} className="ga-juke-ring" aria-hidden="true" style={{ "--ga-juke-reach": `${reach}px` } as CSSProperties} /> : null}
  </>;
}
