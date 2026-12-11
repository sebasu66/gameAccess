/**
 * La página de Game Access (docs/GUI_DESIGN.md §4.59, Seba 2026-11-30): una sola página para todo el
 * modo, una portada de franjas diagonales (SlantIndex.tsx). La franja elegida se ensancha y muestra su sección ahí
 * mismo: no hay ventanas encima. Las fotos van en `assets/revista/` (featureArt.ts).
 */
import type { CSSProperties, ReactNode } from "react";
import { useEffect, useId } from "react";
import { navColor, usePaletteLook } from "./navigation/paletteLook";
import type { NavigationPlaceId } from "./navigation/navigationTree";
import { Check, Sparkles } from "lucide-react";
import { SKETCH_GLYPHS } from "./brandGlyphs";
import { sectionIcon, type SectionIconName } from "./components/ga/sectionIcons";
import AccountCard, { activatePlus } from "./AccountCard";
import { HelpContent } from "./AppHelp";
import { AnnouncementBody, AnnouncementLine } from "./centralDialog/CentralDialogView";
import { useNews } from "./centralDialog/useAnnouncements";
import { GaArticleActions } from "./components/ga/ArticleActions";
import { GaButton } from "./components/ga/Buttons";
import { featureArt, featureArtFocus, featureArtPlace, type FeatureArtName } from "./components/ga/featureArt";
import { GaRelease } from "./components/ga/Changelog";
import { GaPoints, type GaArticleSize } from "./components/ga/Magazine";
import { GaSlantIndex } from "./components/ga/SlantIndex";
import { useBrandCycle } from "./components/ga/useBrandCycle";
import { GaSliceCard, type SliceArt } from "./components/ga/SliceCard";
import { useI18n, type TranslationKey } from "./i18n";
import IntegrationCard from "./integration/IntegrationCard";
import { markSetup, setupPending, useSetupMarks } from "./integration/integrationState";
import { useLibraryScan } from "./libraryScan";
import { STEAM_MEMBERS_KEY } from "./steamLibrary";
import type { CatalogGame } from "./types";
import { PageSearch } from "./navigation/ContentHeader";
import { GAME_ACCESS_CARDS, showGameAccessCard, useGameAccessCard, type GameAccessCard } from "./navigation/gameAccessCard";
import { usePlanStatus } from "./planStatus";
import { useReleaseHistory, type ChangeKind } from "./releaseNotes";
import baseHead from "./assets/plans/plan-card-base-head.webp";
import basicHead from "./assets/plans/plan-card-basic-head.webp";
import baseBody from "./assets/plans/plan-card-base-body.webp";
import baseFoot from "./assets/plans/plan-card-base-foot.webp";
import plusHead from "./assets/plans/plan-card-plus-head.webp";
import plusBody from "./assets/plans/plan-card-plus-body.webp";
import plusFoot from "./assets/plans/plan-card-plus-foot.webp";
import "./home-screen.css";
import "./game-access-hub.css";

/** El fondo con que se instala la portada de Game Access: el que Seba dejó con el lápiz (2026-12-05). Lo que se elija en el modo de edición lo reemplaza. */
const GAME_ACCESS_PAPER = { from: "#1e1518", to: "#6b430a" };

// In English the free plan is BASIC: its card keeps the body and footer, with its own header.
const PLAN_ART: Record<"base" | "basic" | "plus", SliceArt> = { base: { head: baseHead, body: baseBody, foot: baseFoot }, basic: { head: basicHead, body: baseBody, foot: baseFoot }, plus: { head: plusHead, body: plusBody, foot: plusFoot } };

const CHANGE_LABELS: Record<ChangeKind, TranslationKey> = { new: "changeNew", improved: "changeImproved", fixed: "changeFixed" };

/** Una palabra de la marca dibujada como en las hojas del portón: contorno finito que se traza, interior casi transparente. */
const BRAND_ADVANCE = 53;
const BRAND_CELLS = 6;
function BrandWord({ word, line }: { word: string; line: number }) {
  const width = (BRAND_CELLS - 1) * BRAND_ADVANCE + 60;
  const id = useId().replace(/:/g, "");
  return <svg className="ga-hub-word" viewBox={`2 6 ${width - 4} 52`} aria-hidden="true">
    <defs>
      {/* Las guías se evaporan hacia los costados: llenas en el medio y sin tocar el borde. */}
      <linearGradient id={`${id}-guide`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={width} y2="0">
        <stop offset="0" stopColor="currentColor" stopOpacity="0" /><stop offset=".22" stopColor="currentColor" stopOpacity="1" />
        <stop offset=".78" stopColor="currentColor" stopOpacity="1" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient>
      {/* Líneas de barrido, como en un monitor antiguo: un rayado fino y una franja de luz que baja. */}
      <pattern id={`${id}-scan`} width="6" height="3.4" patternUnits="userSpaceOnUse"><rect width="6" height=".9" fill="#fff" /></pattern>
      <linearGradient id={`${id}-sweep`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".7" stopColor="#fff" stopOpacity=".55" /><stop offset=".9" stopColor="#fff" stopOpacity="1" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={`${id}-vguide`} gradientUnits="userSpaceOnUse" x1="0" y1="-26" x2="0" y2="90">
        <stop offset="0" stopColor="currentColor" stopOpacity="0" /><stop offset=".3" stopColor="currentColor" stopOpacity="1" />
        <stop offset=".7" stopColor="currentColor" stopOpacity="1" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient>
    </defs>
    <clipPath id={`${id}-all`}>{[...word].map((letter, index) => <path key={index} transform={`translate(${index * BRAND_ADVANCE} 0)`} d={SKETCH_GLYPHS[letter]} />)}</clipPath>
    <g className="ga-hub-word-guides is-vertical">{Array.from({ length: word.length - 1 }, (_, n) => n * BRAND_ADVANCE + 56.5).map(x => <line key={x} x1={x} y1="-26" x2={x} y2="90" stroke={`url(#${id}-vguide)`} />)}</g>
    <g className="ga-hub-word-guides">{[10, 54].map(y => <line key={y} x1="0" y1={y} x2={width} y2={y} stroke={`url(#${id}-guide)`} />)}</g>
    {[...word].map((letter, index) => <g key={index} transform={`translate(${index * BRAND_ADVANCE} 0)`} style={{ "--i": index + line * 4, "--r": 9 - (index + line * 4) } as CSSProperties}>
      <path className="ga-hub-word-glow" d={SKETCH_GLYPHS[letter]} />
      <path className="ga-hub-word-ghost" d={SKETCH_GLYPHS[letter]} pathLength={1} transform="translate(1.2 1)" />
      {/* El borde va por dentro de la letra: se recorta con su propia forma (el trazo es el doble de grueso y se ve su mitad de adentro). */}
      <clipPath id={`${id}-${index}`}><path d={SKETCH_GLYPHS[letter]} /></clipPath>
      <path className="ga-hub-word-letter" d={SKETCH_GLYPHS[letter]} pathLength={1} clipPath={`url(#${id}-${index})`} />
    </g>)}
    {/* Por dentro de las letras, como una máscara: el rayado de un monitor antiguo que corre despacio y una franja de luz que lo barre. */}
    <g className="ga-hub-word-scan" clipPath={`url(#${id}-all)`} style={{ "--o": `${line * 2.6}s` } as CSSProperties}>
      <rect className="ga-hub-word-lines" x="-10" y="-4" width={width + 20} height="80" fill={`url(#${id}-scan)`} />
      <rect className="ga-hub-word-sweep" x="-10" y="-14" width={width + 20} height="14" fill={`url(#${id}-sweep)`} />
    </g>
  </svg>;
}

/** El icono de una sección, en el lugar donde iría su número: blanco, con un borde oscuro finito, sobre un vidrio. */
const SectionIcon = ({ name }: { name: SectionIconName }) => <span className="ga-slant-icon" aria-hidden="true" style={{ "--ga-slant-icon-src": `url("${sectionIcon(name)}")` } as CSSProperties}>
  <span className="ga-slant-icon-smoke" /><span className="ga-slant-icon-line" />
</span>;

/** Cómo se ve cada sección; el orden en la portada es el de `GAME_ACCESS_CARDS`. */
/** De qué lugar de la navegación toma el color cada sección (la paleta de Configuración › Apariencia). */
const PLACE: Record<GameAccessCard, NavigationPlaceId> = { setup: "explore", news: "play", support: "manage", account: "gameAccess", plan: "settings" };

const CARDS: Record<GameAccessCard, { title: TranslationKey; text: TranslationKey; art: FeatureArtName; icon: ReactNode; size: GaArticleSize }> = {
  news: { title: "navNews", text: "hubNewsText", art: "novedades", icon: <SectionIcon name="novedades" />, size: "regular" },
  // Ayuda y soporte en una sola franja, la última: instrucciones, preguntas y contacto (Seba, 2026-12-07).
  support: { title: "hubSupportTitle", text: "hubSupportText", art: "soporte", icon: <SectionIcon name="soporte" />, size: "regular" },
  account: { title: "navMyAccount", text: "hubAccountText", art: "cuenta", icon: <SectionIcon name="cuenta" />, size: "narrow" },
  plan: { title: "navPlanPlus", text: "hubPlanText", art: "suscripcion", icon: <SectionIcon name="suscripcion" />, size: "wide" },
  // La primera: armar la librería y entender cómo se usa (integration/IntegrationCard.tsx).
  setup: { title: "hubSetupTitle", text: "hubSetupText", art: "faq", icon: <SectionIcon name="integracion" />, size: "wide" },
};

/**
 * Suscripción: las dos tarjetas de plan (§4.41) con su explicación antes y, después, a dónde ir para suscribirse. El
 * precio y las formas de pago viven en la web; acá se llega con un botón.
 */
function Plans() {
  const { t, locale } = useI18n();
  const { plus, trial } = usePlanStatus();
  return <>
    <p>{t("planWhyFree")}</p>
    {/* El botón de siempre, arriba: abajo quedaba al final de un scroll largo, pegado al marco, y no se veía. Abre la
        ventana de PLUS, con el enlace a la web y el lugar para la llave. */}
    <GaArticleActions>
      <GaButton variant="primary" icon={<Sparkles size={16} aria-hidden="true" />} onClick={activatePlus}>{t(plus && !trial ? "planWebButton" : "homeActivatePlus")}</GaButton>
    </GaArticleActions>
    <div className="ga-plan-cards">
      <GaSliceCard className={`ga-plan-card is-base${plus ? "" : " is-current"}`} art={locale === "en" ? PLAN_ART.basic : PLAN_ART.base} title={t("navPlanBase")} titleId="ga-plan-base-title"
        footer={plus ? null : <span className="ga-plan-current">{t("planCurrent")}</span>}>
        <p className="ga-plan-lead">{t("planBaseLead")}</p>
        <ul className="ga-plan-list">{(["planBase1", "planBase2", "planBase3", "planBase4", "planBase5", "planBase6", "planBase7", "planBase8", "planBase9"] as const).map(key => <li key={key}><Check size={16} aria-hidden="true" />{t(key)}</li>)}</ul>
      </GaSliceCard>
      <GaSliceCard className={`ga-plan-card is-plus${plus ? " is-current" : ""}`} art={PLAN_ART.plus} title={t("navPlanPlus")} titleId="ga-plan-plus-title"
        footer={plus ? <span className="ga-plan-current">{t("planCurrent")}</span> : null}>
        <p className="ga-plan-lead">{t("planPlusLead")}</p>
        <ul className="ga-plan-list">{(["planPlus4", "planPlus7", "planPlus9", "planPlus5", "planPlus6", "planPlus2", "planPlus1", "planPlus3", "planPlus8"] as const).map(key => <li key={key}><Check size={16} aria-hidden="true" />{t(key)}</li>)}</ul>
      </GaSliceCard>
    </div>
    <p>{t("planWebMore")}</p>
  </>;
}

/** Los anuncios del proyecto, cuando hay, y el registro de cambios desde la versión instalada hacia atrás. */
function News() {
  const { t, locale } = useI18n();
  const history = useReleaseHistory(locale);
  const announcements = useNews().items.filter(item => !item.games?.length);
  return <>
    {announcements.length ? <section className="ga-home-welcome ga-stack">
      <h3 className="ga-heading">{t("navAnnouncements")}</h3>
      <GaPoints items={announcements.map(item => ({ key: item.id, content: <><h4>{item.title}</h4><AnnouncementBody text={item.body} /></> }))} />
    </section> : null}
    <div>
      {history.map(notes => <GaRelease key={notes.version} title={t("releaseVersion", { version: notes.version })}
        date={notes.date ? new Date(`${notes.date}T12:00:00`).toLocaleDateString(locale, { dateStyle: "long" }) : undefined}
        summary={notes.summary ? <AnnouncementLine text={notes.summary} /> : undefined}
        groups={notes.groups.map(group => ({ key: group.kind, label: t(CHANGE_LABELS[group.kind]), items: group.items.map(line => ({ key: line, content: <AnnouncementLine text={line} /> })) }))} />)}
    </div>
  </>;
}

/** Las guías: el texto de «welcome» de announcements.json, bajo «Instrucciones» (la portada ya da la bienvenida). */
function Guides() {
  const { t } = useI18n();
  const { welcome } = useNews();
  return <>{welcome.map(item => <div key={item.id} className="ga-home-welcome ga-home-welcome-body ga-stack" data-announcement-id={item.id}>
    <h3 className="ga-heading">{t("navInstructions")}</h3>
    <AnnouncementBody text={item.body} />
  </div>)}</>;
}

function CardBody({ card, games }: { card: GameAccessCard; games?: CatalogGame[] }) {
  if (card === "news") return <News />;
  if (card === "setup") return <IntegrationCard />;
  if (card === "plan") return <Plans />;
  if (card === "account") return <AccountCard />;
  // La búsqueda filtra las preguntas de esta ficha (ContentHeader.tsx).
  return <div className="ga-home-help ga-stack" data-ga-search-root><Guides /><div data-no-autofocus><PageSearch section="support" /></div><HelpContent part="faq" /><HelpContent part="contact" /></div>;
}

export default function GameAccessHub({ games }: { games?: CatalogGame[] }) {
  const { t } = useI18n();
  const marks = useSetupMarks();
  // Quien ya tenía la app: sus cuentas sincronizadas y sus juegos instalados cuentan como hechos, sin avisarle nada.
  const scan = useLibraryScan();
  useEffect(() => {
    try { if (JSON.parse(localStorage.getItem(STEAM_MEMBERS_KEY) || "[]").length) markSetup("steam"); } catch { /* nothing synced yet */ }
    if (scan.games.some(game => game.installed)) markSetup("games");
  }, [scan.games]);
  const open = useGameAccessCard();
  const palette = usePaletteLook();
  // La marca se traza como en el portón del inicio (mismas animaciones, en CSS) y cada tres minutos se desdibuja al revés y se vuelve a trazar.
  // Los tres minutos cuentan solo con la aplicación en foco; sin foco se detiene, pero con el logo ya trazado (useBrandCycle.ts).
  const { phase, paused } = useBrandCycle(5_000, 5_200, 180_000);
  return <div className="ga-hub">
    <GaSlantIndex artKey="game-access" paper={GAME_ACCESS_PAPER} open={open} onOpen={id => showGameAccessCard(id as GameAccessCard | null)} badge={<img className="ga-hub-logo" src="/brand/app-icon.png" alt="" draggable={false} />} intro={<>
      <h2 className="ga-hub-title">
        <span className="ga-hub-greet">{t("hubGreeting")}</span>
        <span className="ga-hub-brand" role="img" aria-label="Game Access" data-phase={phase} data-paused={paused ? "" : undefined}><BrandWord word="GAME" line={0} /><BrandWord word="ACCESS" line={1} /></span>
      </h2>
      <p className="ga-hub-lead" data-slant-wrap="">
        {/* Marca de inicio de párrafo: un bloque macizo y tres trazos inclinados que se aflojan, como una señal de avance. */}
        <svg className="ga-hub-mark" viewBox="0 0 40 12" aria-hidden="true"><path d="M3 0h8l-3 12H0z" /><path d="M14 0h3l-3 12h-3z" opacity=".75" /><path d="M20 0h2l-3 12h-2z" opacity=".5" /><path d="M25 0h1.5l-3 12H22z" opacity=".3" /><path d="M30 5.2h10v1.6H30z" opacity=".55" /></svg>
        {t("hubLead")}
      </p>
    </>} items={GAME_ACCESS_CARDS.map(id => ({
      id, icon: CARDS[id].icon, title: t(CARDS[id].title), text: t(CARDS[id].text), art: featureArt(CARDS[id].art), artFocus: featureArtFocus(CARDS[id].art), artPlace: featureArtPlace(CARDS[id].art), size: CARDS[id].size, tint: navColor(palette, PLACE[id]),
      content: <CardBody card={id} games={games} />,
      beat: id === "setup" && setupPending(marks),
    }))} />
  </div>;
}
