import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { CatalogGame } from "../../types";
import JukeboxCubes from "./JukeboxCubes";
import { findFocus, frame, type Picture } from "./jukeboxFraming";
import { SETTLE_MS } from "./jukeboxMath";

const picturesOf = (game: CatalogGame) => [
  game.app_id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/library_hero.jpg` : undefined,
  game.hero_image ?? undefined, game.header_image ?? undefined,
].filter((source): source is string => Boolean(source));

/**
 * El fondo grande: la imagen del juego elegido —la que le puso el jugador, si le puso una—. Apenas se pasa a otro juego,
 * la imagen vieja se apaga en un fondo de espera del color del género: nunca queda un juego bajo el logo de otro. La
 * nueva se pide cuando el dial se queda quieto (la primera, enseguida) y entra con el efecto elegido. Cada imagen se
 * encuadra según dónde tiene su motivo, para que quede en la parte despejada de la pantalla.
 */
export default function JukeboxBackdrop({ game, pictureOf, effect }: { game: CatalogGame; pictureOf: (game: CatalogGame) => string | undefined; effect: string }) {
  const [loaded, setLoaded] = useState("");
  const [waved, setWaved] = useState("");
  const [pictures, setPictures] = useState<Record<string, Picture>>({});
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const probe = useRef<HTMLSpanElement>(null);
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
    const timer = setTimeout(() => setShown(game), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [game, shown.id]);
  const leaving = game.id !== shown.id;
  const own = pictureOf(shown);
  const source = [...own ? [own] : [], ...picturesOf(shown)].find(item => !failed.includes(item));
  const ready = Boolean(source) && loaded === source;
  const take = `${source} ${effect}`;
  const waving = ready && !leaving && effect === "cubes" && waved !== take;
  const framing = source ? frame(pictures[source], stage.width, stage.height) : undefined;
  // El círculo nace en el centro del dial: la esquina de abajo a la izquierda de la escena, vista desde la imagen.
  const circle = { "--ga-juke-cx": `${-(framing?.left ?? 0)}px`, "--ga-juke-reach": `${Math.ceil(Math.hypot(stage.width, stage.height))}px` } as CSSProperties;
  const arrived = async (image: HTMLImageElement, from: string) => {
    const ratio = image.naturalWidth / image.naturalHeight || 16 / 9;
    const focus = await findFocus(from);
    setPictures(was => ({ ...was, [from]: { ratio, focus } }));
    setLoaded(from);
  };
  return <>
    <span ref={probe} className="ga-juke-probe" aria-hidden="true" />
    <span className="ga-juke-wait" aria-hidden="true" />
    {source ? <img key={take} className="ga-juke-back" data-ready={(ready && !waving) || undefined} data-leaving={leaving || undefined} src={source} alt="" draggable={false} style={{ ...framing, ...circle }}
      onLoad={event => void arrived(event.currentTarget, source)} onError={() => setFailed(was => [...was, source])} /> : null}
    {source && waving ? <JukeboxCubes key={`wave ${take}`} source={source} style={framing} onDone={() => setWaved(take)} /> : null}
    {ready && !leaving && framing && framing.left + framing.width < stage.width - 1 ? <span className="ga-juke-back-fade" aria-hidden="true" style={{ left: framing.left + framing.width }} /> : null}
  </>;
}
