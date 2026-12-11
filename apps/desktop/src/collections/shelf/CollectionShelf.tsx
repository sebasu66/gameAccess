import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Info, LayoutTemplate, Play } from "lucide-react";
import { GaButton, GaIconButton } from "../../components/ga/Buttons";
import { useI18n } from "../../i18n";
import SteamCover from "../../SteamCover";
import type { CatalogGame } from "../../types";
import ArchEmbers from "../arch/ArchEmbers";
import CollectionGear from "../CollectionGear";
import { RaceLogo } from "../CollectionRace";
import { useCollectionPage } from "../collectionPageServices";
import { openCollectionStudio, type Collection } from "../collections";
import { titleLogo } from "../rpgTitle";
import wall from "../../assets/estante/pared.webp";
import cabinet from "../../assets/estante/mueble.webp";
import hero from "../../assets/estante/sujeta-heroe.webp";
import foe from "../../assets/estante/sujeta-monstruo.webp";
import candles from "../../assets/estante/velas.webp";
import { spineArt } from "./spineArt";
import "./collection-shelf.css";

/** Los tomos que entran en el estante; con más juegos, se pasa de página. */
const SHELF_PAGE = 11;
/** Alturas y gruesos algo distintos, como en un estante de verdad. */
const WIDTHS = [3.3, 2.9, 3.6, 3.1, 2.8, 3.4];
const HEIGHTS = [24, 22.4, 25, 23.2, 21.8, 24.4, 22.8];
/** Ancho sobre alto de una tapa, y lo que mide el hueco entre los dos sujetalibros (en `--ga-shelf-u`). */
const COVER_RATIO = .667;
const SHELF_ROOM = 48;

/**
 * La distribución **«librería arcana»** de una colección (maqueta `examples/colecciones-libreria/libreria.html`, Seba,
 * 2026-12-08): cada juego es un tomo en un mueble con dos sujetalibros; al tocarlo se abre y muestra su portada, con
 * Jugar (o su ficha, si no lo tenés).
 */
export default function CollectionShelf({ collection, games }: { collection: Collection; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const logo = titleLogo(collection.name);
  const services = useCollectionPage();
  const [page, setPage] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const pages = Math.max(1, Math.ceil(games.length / SHELF_PAGE));
  const shownPage = Math.min(page, pages - 1);
  const books = games.slice(shownPage * SHELF_PAGE, (shownPage + 1) * SHELF_PAGE);
  // Sin elegir ninguno, queda abierto el segundo, así se ve de qué se trata.
  const open = books.find(game => game.id === chosen) ?? books[Math.min(1, books.length - 1)];
  /** El que se acaba de cerrar: hace el camino de vuelta hasta su lugar. */
  const [closing, setClosing] = useState<number | null>(null);
  const choose = (id: number) => {
    if (id === open?.id) return;
    setClosing(open?.id ?? null);
    setChosen(id);
  };
  const turnTo = (next: number) => { setPage(next); setChosen(null); setClosing(null); };
  // Los lomos se afinan lo justo para que, con un tomo abierto, la fila entre en el estante: así no se deforman.
  const openWidth = open ? HEIGHTS[books.indexOf(open) % HEIGHTS.length] * COVER_RATIO : 0;
  const spines = books.reduce((sum, game, place) => sum + (game === open ? 0 : WIDTHS[place % WIDTHS.length]), 0);
  const fit = Math.min(1, (SHELF_ROOM - openWidth - books.length * .12) / (spines || 1));

  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [games.length === 0]);
  const u = Math.min(size.width, size.height * 16 / 9) / 100;

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--ga-shelf-px", ((event.clientX - box.left) / box.width - .5).toFixed(3));
    event.currentTarget.style.setProperty("--ga-shelf-py", ((event.clientY - box.top) / box.height - .5).toFixed(3));
  };

  if (!games.length) return <div className="ga-race-empty ga-stack">
    <p>{t("colRaceEmpty")}</p>
    <div className="ga-actions"><GaButton variant="primary" icon={<LayoutTemplate size={18} aria-hidden="true" />} onClick={() => openCollectionStudio(collection.id, "games")}>{t("colGearGames")}</GaButton></div>
  </div>;

  return <div ref={stage} className="ga-shelf ga-full-view" onPointerMove={follow} style={{ "--ga-shelf-u": `${u}px` } as CSSProperties}>
    <div className="ga-shelf-plane" data-depth="wall"><img className="ga-shelf-wall" src={wall} alt="" draggable={false} /></div>
    <div className="ga-shelf-plane" data-depth="wall"><div className="ga-shelf-glow" /></div>
    <ArchEmbers />
    <div className="ga-shelf-plane" data-depth="cabinet">
      <section className="ga-shelf-cabinet">
        <img className="ga-shelf-wood" src={cabinet} alt="" draggable={false} />
        <div className="ga-shelf-inside">
          <div className="ga-shelf-bookend" data-side="left"><img src={hero} alt="" draggable={false} /></div>
          <div className="ga-shelf-books">
            {books.map((game, place) => {
              const on = game.id === open?.id, owned = services.owned(game);
              const art = spineArt(game.app_id), leaving = !on && game.id === closing;
              const style = { "--ga-shelf-w": WIDTHS[place % WIDTHS.length] * fit, "--ga-shelf-h": HEIGHTS[place % HEIGHTS.length] } as CSSProperties;
              return <div key={game.id} className="ga-shelf-book" data-open={on || undefined} data-closing={leaving || undefined} data-art={art ? true : undefined} data-missing={owned ? undefined : true} style={style}>
                {/* El tomo es una caja de dos caras: el lomo al frente y la tapa a su derecha, hacia el fondo. */}
                <div className="ga-shelf-volume" onAnimationEnd={leaving ? () => setClosing(null) : undefined}>
                  <button type="button" className="ga-shelf-spine" aria-label={game.name} aria-expanded={on} title={game.name} onClick={() => choose(game.id)}>
                    <span className="ga-shelf-skin">{art ? <img src={art} alt="" draggable={false} /> : <SteamCover game={game} />}</span>
                    {/* El lomo pintado trae sus propios dorados. */}
                    {art ? null : <>
                      <span className="ga-shelf-band" data-edge="top" aria-hidden="true" />
                      <span className="ga-shelf-band" data-edge="bottom" aria-hidden="true" />
                    </>}
                    <span className="ga-shelf-name"><RaceLogo appId={game.app_id} name={game.name} /></span>
                  </button>
                  {on || leaving ? <div className="ga-shelf-front" aria-hidden="true"><SteamCover game={game} /></div> : null}
                </div>
                {on ? <div className="ga-shelf-actions ga-actions">
                  {owned ? <>
                    <GaButton variant="primary" icon={<Play size={18} aria-hidden="true" />} onClick={() => void services.play(game)}>{t("flipPlay")}</GaButton>
                    <GaIconButton icon={<Info size={18} aria-hidden="true" />} label={t("infoMenu")} onClick={() => services.details(game)} />
                  </> : <GaButton variant="primary" icon={<Info size={18} aria-hidden="true" />} onClick={() => services.details(game)}>{t("colArchSheet")}</GaButton>}
                </div> : null}
              </div>;
            })}
          </div>
          <div className="ga-shelf-bookend" data-side="right"><img src={foe} alt="" draggable={false} /></div>
        </div>
        <h2 className={logo ? "ga-shelf-logo" : "ga-shelf-plaque"}>{logo ? <img src={logo} alt={collection.name} draggable={false} /> : collection.name}</h2>
      </section>
    </div>
    <div className="ga-shelf-plane" data-depth="front">
      <img className="ga-shelf-candles" data-side="left" src={candles} alt="" draggable={false} />
      <img className="ga-shelf-candles" data-side="right" src={candles} alt="" draggable={false} />
    </div>
    <div className="ga-shelf-vignette" />
    <CollectionGear collection={collection} part="games" className="ga-col-gear-corner" />
    {pages > 1 ? <div className="ga-shelf-pages">
      <span className="ga-hint">{t("colRaceCount", { from: shownPage * SHELF_PAGE + 1, to: shownPage * SHELF_PAGE + books.length, total: games.length })}</span>
      <GaIconButton icon={<ChevronLeft size={18} />} label={t("colRacePrev")} disabled={shownPage === 0} onClick={() => turnTo(shownPage - 1)} />
      <GaIconButton icon={<ChevronRight size={18} />} label={t("colRaceNext")} disabled={shownPage === pages - 1} onClick={() => turnTo(shownPage + 1)} />
    </div> : null}
  </div>;
}
