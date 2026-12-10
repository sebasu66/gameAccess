import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CatalogGame } from "../../types";
import JukeboxCubes from "./JukeboxCubes";
import { findFocus, frame, type Picture } from "./jukeboxFraming";
import { SETTLE_MS } from "./jukeboxMath";

const picturesOf = (game: CatalogGame) => [
  game.app_id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/library_hero.jpg` : undefined,
  game.hero_image ?? undefined, game.header_image ?? undefined,
].filter((source): source is string => Boolean(source));

/**
 * El fondo grande: la imagen del juego elegido —la que le puso el jugador, si le puso una—. Mientras se gira el dial
 * queda la del anterior; la nueva se pide recién cuando se queda quieto (la primera, enseguida). Cuando termina de
 * cargar, entra sobre la anterior con el efecto elegido. Cada imagen se encuadra según dónde tiene su motivo, para que
 * quede en la parte despejada de la pantalla.
 */
export default function JukeboxBackdrop({ game, pictureOf, effect }: { game: CatalogGame; pictureOf: (game: CatalogGame) => string | undefined; effect: string }) {
  const [loaded, setLoaded] = useState<{ now?: string; before?: string }>({});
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
  });
  const [shown, setShown] = useState(game);
  const [failed, setFailed] = useState<readonly string[]>([]);
  useEffect(() => {
    if (game.id === shown.id) return;
    const timer = setTimeout(() => setShown(game), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [game, shown.id]);
  const own = pictureOf(shown);
  const source = [...own ? [own] : [], ...picturesOf(shown)].find(item => !failed.includes(item));
  if (!source) return null;
  const ready = loaded.now === source;
  const under = ready ? loaded.before : loaded.now;
  const take = `${source} ${effect}`;
  const waving = ready && effect === "cubes" && waved !== take;
  const framing = (item: string) => frame(pictures[item], stage.width, stage.height);
  const arrived = async (image: HTMLImageElement) => {
    const ratio = image.naturalWidth / image.naturalHeight || 16 / 9;
    const focus = await findFocus(source);
    setPictures(was => ({ ...was, [source]: { ratio, focus } }));
    setLoaded(was => was.now === source ? was : { now: source, before: was.now });
  };
  const shownFrame = framing(ready ? source : under ?? source);
  return <>
    <span ref={probe} className="ga-juke-probe" aria-hidden="true" />
    {under ? <img key={under} className="ga-juke-back" data-old src={under} alt="" draggable={false} style={framing(under)} /> : null}
    <img key={take} className="ga-juke-back" data-ready={(ready && !waving) || undefined} src={source} alt="" draggable={false} style={framing(source)}
      onLoad={event => void arrived(event.currentTarget)} onError={() => setFailed(was => [...was, source])} />
    {waving ? <JukeboxCubes key={`wave ${take}`} source={source} style={framing(source)} onDone={() => setWaved(take)} /> : null}
    {shownFrame && shownFrame.left + shownFrame.width < stage.width - 1 ? <span className="ga-juke-back-fade" aria-hidden="true" style={{ left: shownFrame.left + shownFrame.width }} /> : null}
  </>;
}
