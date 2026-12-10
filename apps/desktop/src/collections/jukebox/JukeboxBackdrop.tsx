import { useEffect, useState } from "react";
import type { CatalogGame } from "../../types";
import { SETTLE_MS } from "./jukeboxMath";

const picturesOf = (game: CatalogGame) => [
  game.app_id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.app_id}/library_hero.jpg` : undefined,
  game.hero_image ?? undefined, game.header_image ?? undefined,
].filter((source): source is string => Boolean(source));

/**
 * El fondo grande: la imagen del juego elegido —la que le puso el jugador, si le puso una—. Mientras se gira el dial
 * queda la del anterior; la nueva se pide recién cuando se queda quieto (la primera, enseguida).
 */
export default function JukeboxBackdrop({ game, pictureOf }: { game: CatalogGame; pictureOf: (game: CatalogGame) => string | undefined }) {
  const [shown, setShown] = useState(game);
  const [failed, setFailed] = useState<readonly string[]>([]);
  useEffect(() => {
    if (game.id === shown.id) return;
    const timer = setTimeout(() => setShown(game), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [game, shown.id]);
  const own = pictureOf(shown);
  const source = [...own ? [own] : [], ...picturesOf(shown)].find(item => !failed.includes(item));
  return source ? <img key={source} className="ga-juke-back" src={source} alt="" draggable={false} onError={() => setFailed(was => [...was, source])} /> : null;
}
