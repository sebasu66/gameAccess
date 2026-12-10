import { useEffect, useState } from "react";
import type { CatalogGame } from "../../types";
import JukeboxCubes from "./JukeboxCubes";
import { SETTLE_MS } from "./jukeboxMath";

const picturesOf = (game: CatalogGame) => [
  game.app_id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/library_hero.jpg` : undefined,
  game.hero_image ?? undefined, game.header_image ?? undefined,
].filter((source): source is string => Boolean(source));

/**
 * El fondo grande: la imagen del juego elegido —la que le puso el jugador, si le puso una—. Mientras se gira el dial
 * queda la del anterior; la nueva se pide recién cuando se queda quieto (la primera, enseguida). Cuando termina de
 * cargar, entra sobre la anterior con el efecto elegido.
 */
export default function JukeboxBackdrop({ game, pictureOf, effect }: { game: CatalogGame; pictureOf: (game: CatalogGame) => string | undefined; effect: string }) {
  const [loaded, setLoaded] = useState<{ now?: string; before?: string }>({});
  const [waved, setWaved] = useState("");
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
  return <>
    {under ? <img key={under} className="ga-juke-back" data-old src={under} alt="" draggable={false} /> : null}
    <img key={take} className="ga-juke-back" data-ready={(ready && !waving) || undefined} src={source} alt="" draggable={false}
      onLoad={() => setLoaded(was => was.now === source ? was : { now: source, before: was.now })} onError={() => setFailed(was => [...was, source])} />
    {waving ? <JukeboxCubes key={`wave ${take}`} source={source} onDone={() => setWaved(take)} /> : null}
  </>;
}
