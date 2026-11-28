import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Info, Play } from "lucide-react";
import { useI18n } from "../i18n";
import SteamCover from "../SteamCover";
import type { CatalogGame } from "../types";
import "./collection-race.css";

/**
 * La distribución **«barras diagonales»** de una colección, traída de la maqueta `examples/colecciones/carreras.html`
 * (Encargo 2 de vault/Colecciones.md; Seba pidió empezar por una sola, 2026-11-27).
 *
 * Cinco barras inclinadas, pegadas, con la carátula adentro; la que está debajo del puntero —o la elegida con el
 * teclado— se ensancha, muestra su nombre grande y saca sus dos botones, jugar y ver la ficha. Las flechas pasan de
 * a cinco. La inclinación y cuántas entran son los parámetros de la maqueta (`angulo_grados`, `barras_visibles`) y
 * viven en `templates/base.css`, no acá.
 */
const PAGE = 5;

export interface CollectionRaceProps {
  games: readonly CatalogGame[];
  onPlay?: (game: CatalogGame) => void | Promise<void>;
  onDetails?: (game: CatalogGame) => void;
}

export default function CollectionRace({ games, onPlay, onDetails }: CollectionRaceProps) {
  const { t } = useI18n();
  const [start, setStart] = useState(0);
  const [active, setActive] = useState(0);
  // Si la colección cambia de juegos, la página vuelve al principio en vez de quedar fuera de rango.
  useEffect(() => { setStart(0); setActive(0); }, [games.length]);

  const last = Math.max(0, games.length - 1);
  const shown = games.slice(start, start + PAGE);
  const move = (step: number) => {
    const next = Math.max(0, Math.min(Math.floor(last / PAGE) * PAGE, start + step * PAGE));
    setStart(next);
    setActive(next);
  };

  if (!games.length) return <p className="ga-race-empty">{t("colRaceEmpty")}</p>;

  return <div className="ga-race">
    <div className="ga-race-tools">
      <span className="ga-race-count">{t("colRaceCount", { from: start + 1, to: Math.min(start + PAGE, games.length), total: games.length })}</span>
      <div className="ga-race-paging">
        <button type="button" className="ga-race-arrow" aria-label={t("colRacePrev")} disabled={start === 0} onClick={() => move(-1)}><ChevronLeft size={18} /></button>
        <button type="button" className="ga-race-arrow" aria-label={t("colRaceNext")} disabled={start + PAGE >= games.length} onClick={() => move(1)}><ChevronRight size={18} /></button>
      </div>
    </div>
    <div className="ga-race-board">
      {shown.map((game, slot) => {
        const index = start + slot;
        const on = index === active;
        return <div key={game.id} className="ga-race-slice" data-on={on || undefined}>
          <button type="button" className="ga-race-game" aria-pressed={on} aria-label={game.name}
            onPointerEnter={event => { if (event.pointerType === "mouse") setActive(index); }}
            onFocus={() => setActive(index)}
            onClick={() => { if (on) void onPlay?.(game); else setActive(index); }}>
            {/* La carátula va enderezada adentro de la barra: la barra está inclinada, la imagen no. */}
            <span className="ga-race-art"><SteamCover game={game} /></span>
            <span className="ga-race-name">{game.name}</span>
          </button>
          {on ? <div className="ga-race-actions">
            <button type="button" className="ga-race-action is-main" onClick={() => void onPlay?.(game)}><Play size={14} aria-hidden="true" />{t("flipPlay")}</button>
            <button type="button" className="ga-race-action" onClick={() => onDetails?.(game)}><Info size={14} aria-hidden="true" />{t("infoMenu")}</button>
          </div> : null}
        </div>;
      })}
    </div>
  </div>;
}
