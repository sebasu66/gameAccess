import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Info, LayoutTemplate, Play } from "lucide-react";
import { GaButton, GaIconButton } from "../../components/ga/Buttons";
import { useOwnPictures } from "../../gameImages";
import { useI18n } from "../../i18n";
import type { CatalogGame } from "../../types";
import CollectionGear from "../CollectionGear";
import { RaceLogo, useGameText } from "../CollectionRace";
import { useCollectionPage } from "../collectionPageServices";
import { gameKey, openCollectionStudio, type Collection } from "../collections";
import ArchEmbers from "./ArchEmbers";
import ArchFacts from "./ArchFacts";
import { ARCH_PAGE, archPieces } from "./archGames";
import { archSpots, BOARD } from "./archLayout";
import arch from "../../assets/arco/arco-ventanas.webp";
import sky from "../../assets/arco/cielo.webp";
import lantern from "../../assets/arco/farol.webp";
import mountains from "../../assets/arco/montanas.webp";
import { titleLogo } from "../rpgTitle";
import "./collection-arch.css";

/**
 * La distribución **«miniaturas»** de una colección (maqueta `examples/colecciones-libreria`, Seba, 2026-12-08): cada
 * juego es una figura de mesa parada en primer plano, con su nombre en una bandera detrás; acercarse a una la agranda y
 * su imagen aparece en el cielo del arco, con su logo, su descripción y Jugar (o su ficha, si no lo tenés).
 */
const steamHero = (appId: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`;
/** Proporción de `library_hero.jpg`. */
const HERO_RATIO = 1920 / 620;

export default function CollectionArch({ collection, games }: { collection: Collection; games: readonly CatalogGame[] }) {
  const { t } = useI18n();
  const logo = titleLogo(collection.name);
  const services = useCollectionPage();
  const [page, setPage] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  // En el orden de la colección, que es el que el jugador acomoda en el árbol; las ocultas no ocupan lugar.
  const visible = useMemo(() => {
    const rank = (game: CatalogGame) => { const at = collection.games.indexOf(gameKey(game)); return at < 0 ? collection.games.length : at; };
    return games.filter(game => !collection.figures?.[String(gameKey(game))]?.hidden).sort((a, b) => rank(a) - rank(b));
  }, [games, collection.games, collection.figures]);
  const pages = Math.max(1, Math.ceil(visible.length / ARCH_PAGE));
  const shownPage = Math.min(page, pages - 1);
  const pieces = useMemo(() => archPieces(visible.slice(shownPage * ARCH_PAGE, (shownPage + 1) * ARCH_PAGE), collection.figures), [visible, shownPage, collection.figures]);
  const pictures = useOwnPictures(pieces.map(piece => piece.own));
  const index = pieces.findIndex(piece => piece.game.id === chosen);
  const current = index >= 0 ? pieces[index] : null;
  const text = useGameText(current?.game);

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
  const spots = archSpots(pieces, index, u || 1);

  // El parallax: la hoja corre cada plano según su profundidad.
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--ga-arch-px", ((event.clientX - box.left) / box.width - .5).toFixed(3));
    event.currentTarget.style.setProperty("--ga-arch-py", ((event.clientY - box.top) / box.height - .5).toFixed(3));
  };

  if (!games.length) return <div className="ga-race-empty ga-stack">
    <p>{t("colRaceEmpty")}</p>
    <div className="ga-actions"><GaButton variant="primary" icon={<LayoutTemplate size={18} aria-hidden="true" />} onClick={() => openCollectionStudio(collection.id, "games")}>{t("colGearGames")}</GaButton></div>
  </div>;

  // La imagen del elegido, con su punto de interés al centro de la visión y sin huecos a los costados.
  // `cqh` es una centésima del alto del plano (la escena más su margen del parallax): las medidas de la hoja.
  const cqh = size.height * 1.06 / 100;
  const artWidth = 44 * cqh, drawn = 36 * cqh * HERO_RATIO;
  const shift = current ? Math.min(0, Math.max(artWidth - drawn, artWidth / 2 - current.focus * drawn)) : 0;
  const hero = current?.game.app_id ? steamHero(current.game.app_id) : undefined;
  const owned = current ? services.owned(current.game) : true;

  return <div ref={stage} className="ga-arch ga-full-view" onPointerMove={follow} style={{ "--ga-arch-u": `${u}px` } as CSSProperties}>
    <div className="ga-arch-plane" data-depth="sky"><img className="ga-arch-sky" src={sky} alt="" draggable={false} /></div>
    <div className="ga-arch-plane" data-depth="mountains"><img className="ga-arch-mountains" src={mountains} alt="" draggable={false} /></div>
    <div className="ga-arch-plane" data-depth="haze"><div className="ga-arch-haze" /></div>
    <div className="ga-arch-plane" data-depth="vision">
      <div className="ga-arch-vision"><div key={hero} className="ga-arch-art" data-on={hero ? true : undefined} style={hero ? { backgroundImage: `url("${hero}")`, backgroundPosition: `${shift}px 0` } : undefined} /></div>
    </div>
    <div className="ga-arch-plane" data-depth="arch"><img className="ga-arch-stone" src={arch} alt="" draggable={false} /></div>
    <ArchEmbers />
    <div className="ga-arch-plane" data-depth="front">
      <h2 className="ga-arch-title">{logo ? <img className="ga-arch-title-logo" src={logo} alt={collection.name} draggable={false} /> : collection.name}</h2>
      {current ? null : <p className="ga-arch-invite">{t("colArchInvite")}</p>}
      <img className="ga-arch-lantern" data-side="left" src={lantern} alt="" draggable={false} />
      <img className="ga-arch-lantern" data-side="right" src={lantern} alt="" draggable={false} />
    </div>
    <div className="ga-arch-plane" data-depth="floor"><div className="ga-arch-floor" /></div>
    <div className="ga-arch-plane" data-depth="smoke"><div className="ga-arch-smoke" /></div>
    <div className="ga-arch-plane" data-depth="board">
      <div className="ga-arch-board" style={{ width: BOARD.width * u, height: BOARD.height * u }}>
        {pieces.map((piece, place) => {
          const spot = spots[place], on = place === index;
          const choose = () => setChosen(piece.game.id);
          const own = piece.own ? pictures.get(piece.own) || undefined : undefined;
          const figure = own ?? piece.figure;
          return <button key={piece.game.id} type="button" className="ga-arch-figure" data-near={piece.near || undefined} data-on={on || undefined} data-mirror={piece.mirror || undefined} data-flag={piece.flag} data-own={own ? true : undefined} data-missing={services.owned(piece.game) ? undefined : true}
            aria-label={piece.game.name} aria-pressed={on} style={{ left: spot.left, bottom: spot.bottom, height: spot.figure }}
            onPointerEnter={choose} onFocus={choose} onClick={choose}>
            {/* Su sombra en el piso: la luz viene de la cámara, así que cae hacia atrás y se abre hacia afuera. */}
            <span className="ga-arch-shadow" aria-hidden="true"><img src={figure} alt="" draggable={false} /></span>
            {on ? <ArchFacts game={piece.game} /> : null}
            {/* El mástil detrás de la figura, con la bandera de su nombre. */}
            <span className="ga-arch-banner" aria-hidden="true">
              <span className="ga-arch-key" data-color={piece.color}><span className="ga-arch-name">{piece.short}</span></span>
            </span>
            <img src={figure} alt="" draggable={false} />
          </button>;
        })}
      </div>
    </div>
    {/* La ficha va delante del arco para poder tocar sus botones. */}
    <div className="ga-arch-plane" data-depth="card">
      {current ? <div key={current.game.id} className="ga-arch-vision">
        <div className="ga-arch-card">
          <h3 className="ga-arch-logo"><RaceLogo appId={current.game.app_id} name={current.game.name} /></h3>
          {owned ? null : <p className="ga-arch-note">{t("colNotOwned")}</p>}
          {text ? <p className="ga-arch-text">{text}</p> : null}
          <div className="ga-actions">
            {owned ? <>
              <GaButton variant="primary" icon={<Play size={18} aria-hidden="true" />} onClick={() => void services.play(current.game)}>{t("flipPlay")}</GaButton>
              <GaButton icon={<Info size={18} aria-hidden="true" />} onClick={() => services.details(current.game)}>{t("infoMenu")}</GaButton>
            </> : <GaButton variant="primary" icon={<Info size={18} aria-hidden="true" />} onClick={() => services.details(current.game)}>{t("colArchSheet")}</GaButton>}
          </div>
        </div>
      </div> : null}
    </div>
    <div className="ga-arch-vignette" />
    <CollectionGear collection={collection} part="games" className="ga-col-gear-corner" />
    {pages > 1 ? <div className="ga-arch-pages">
      <span className="ga-hint">{t("colRaceCount", { from: shownPage * ARCH_PAGE + 1, to: shownPage * ARCH_PAGE + pieces.length, total: visible.length })}</span>
      <GaIconButton icon={<ChevronLeft size={18} />} label={t("colRacePrev")} disabled={shownPage === 0} onClick={() => { setPage(shownPage - 1); setChosen(null); }} />
      <GaIconButton icon={<ChevronRight size={18} />} label={t("colRaceNext")} disabled={shownPage === pages - 1} onClick={() => { setPage(shownPage + 1); setChosen(null); }} />
    </div> : null}
  </div>;
}
