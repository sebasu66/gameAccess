/**
 * La página de Game Access (docs/GUI_DESIGN.md §4.59, Seba 2026-11-30): una sola página para todo el
 * modo, una portada de franjas diagonales (SlantIndex.tsx). La franja elegida se ensancha y muestra su sección ahí
 * mismo: no hay ventanas encima. Las fotos van en `assets/revista/` (featureArt.ts).
 */
import type { CSSProperties, ReactNode } from "react";
import { useRef } from "react";
import { gsap, useGSAP } from "./motion/gsap";
import { navColor, usePaletteLook } from "./navigation/paletteLook";
import type { NavigationPlaceId } from "./navigation/navigationTree";
import { Check, Sparkles } from "lucide-react";
import { SKETCH_GLYPHS } from "./brandGlyphs";
import { sectionIcon, type SectionIconName } from "./components/ga/sectionIcons";
import AccountCard, { activatePlus, useAccount } from "./AccountCard";
import { HelpContent } from "./AppHelp";
import { AnnouncementBody, AnnouncementLine } from "./centralDialog/CentralDialogView";
import { useNews } from "./centralDialog/useAnnouncements";
import { GaArticleActions } from "./components/ga/ArticleActions";
import { GaButton } from "./components/ga/Buttons";
import { featureArt, featureArtFocus, featureArtPlace, type FeatureArtName } from "./components/ga/featureArt";
import { GaRelease } from "./components/ga/Changelog";
import { GaPoints, type GaArticleSize } from "./components/ga/Magazine";
import { GaSlantIndex } from "./components/ga/SlantIndex";
import { GaSliceCard, type SliceArt } from "./components/ga/SliceCard";
import { useI18n, type TranslationKey } from "./i18n";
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

// In English the free plan is BASIC: its card keeps the body and footer, with its own header.
const PLAN_ART: Record<"base" | "basic" | "plus", SliceArt> = { base: { head: baseHead, body: baseBody, foot: baseFoot }, basic: { head: basicHead, body: baseBody, foot: baseFoot }, plus: { head: plusHead, body: plusBody, foot: plusFoot } };

const CHANGE_LABELS: Record<ChangeKind, TranslationKey> = { new: "changeNew", improved: "changeImproved", fixed: "changeFixed" };

/** Una palabra de la marca dibujada como en las hojas del portón: contorno finito que se traza, interior casi transparente. */
const BRAND_ADVANCE = 53;
const BRAND_CELLS = 6;
function BrandWord({ word, line }: { word: string; line: number }) {
  const width = (BRAND_CELLS - 1) * BRAND_ADVANCE + 60;
  return <svg className="ga-hub-word" viewBox={`2 6 ${width - 4} 52`} aria-hidden="true">
    <g className="ga-hub-word-guides">{[10, 54].map(y => <line key={y} x1="-40" y1={y} x2={width + 40} y2={y} pathLength={1} />)}</g>
    {[...word].map((letter, index) => <g key={index} transform={`translate(${index * BRAND_ADVANCE} 0)`} style={{ "--i": index + line * 4 } as CSSProperties}>
      <path className="ga-hub-word-ghost" d={SKETCH_GLYPHS[letter]} pathLength={1} transform="translate(1.2 1)" />
      <path className="ga-hub-word-letter" d={SKETCH_GLYPHS[letter]} pathLength={1} />
    </g>)}
  </svg>;
}

/** El icono de una sección, en el lugar donde iría su número: blanco, con un borde oscuro finito, sobre un vidrio. */
const SectionIcon = ({ name }: { name: SectionIconName }) => <span className="ga-slant-icon" aria-hidden="true" style={{ "--ga-slant-icon-src": `url("${sectionIcon(name)}")` } as CSSProperties}>
  <span className="ga-slant-icon-smoke" /><span className="ga-slant-icon-line" />
</span>;

/** Cómo se ve cada sección; el orden en la portada es el de `GAME_ACCESS_CARDS`. */
/** De qué lugar de la navegación toma el color cada sección (la paleta de Configuración › Apariencia). */
const PLACE: Record<GameAccessCard, NavigationPlaceId> = { help: "explore", news: "play", support: "manage", account: "gameAccess", plan: "settings" };

const CARDS: Record<GameAccessCard, { title: TranslationKey; text: TranslationKey; art: FeatureArtName; icon: ReactNode; size: GaArticleSize }> = {
  news: { title: "navNews", text: "hubNewsText", art: "novedades", icon: <SectionIcon name="novedades" />, size: "regular" },
  support: { title: "navSupport", text: "hubSupportText", art: "soporte", icon: <SectionIcon name="soporte" />, size: "narrow" },
  account: { title: "navMyAccount", text: "hubAccountText", art: "cuenta", icon: <SectionIcon name="cuenta" />, size: "narrow" },
  plan: { title: "navPlanPlus", text: "hubPlanText", art: "suscripcion", icon: <SectionIcon name="suscripcion" />, size: "wide" },
  // Ayuda lleva adentro las guías y las preguntas frecuentes (Seba, 2026-12-02): es una sola franja, la primera.
  help: { title: "hubHelpTitle", text: "hubHelpText", art: "faq", icon: <SectionIcon name="ayuda" />, size: "regular" },
};

/**
 * Suscripción: las dos tarjetas de plan (§4.41) con su explicación antes y, después, a dónde ir para suscribirse. El
 * precio y las formas de pago viven en la web; acá se llega con un botón.
 */
function Plans() {
  const { t, locale } = useI18n();
  const { plus } = usePlanStatus();
  return <>
    <p>{t("planWhyFree")}</p>
    {/* El botón de siempre, arriba: abajo quedaba al final de un scroll largo, pegado al marco, y no se veía. Abre la
        ventana de PLUS, con el enlace a la web y el lugar para la llave. */}
    <GaArticleActions>
      <GaButton variant="primary" icon={<Sparkles size={16} aria-hidden="true" />} onClick={activatePlus}>{t(plus ? "planWebButton" : "homeActivatePlus")}</GaButton>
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

/** Las guías: la bienvenida (announcements.json, «welcome»). */
function Guides() {
  const { welcome } = useNews();
  return <>{welcome.map(item => <div key={item.id} className="ga-home-welcome ga-home-welcome-body ga-stack" data-announcement-id={item.id}>
    <h3 className="ga-heading">{item.title}</h3>
    <AnnouncementBody text={item.body} />
  </div>)}</>;
}

function CardBody({ card }: { card: GameAccessCard }) {
  if (card === "news") return <News />;
  if (card === "help") return <div className="ga-home-help ga-stack" data-ga-search-root><Guides /><div data-no-autofocus><PageSearch section="support" /></div><HelpContent part="faq" /></div>;
  if (card === "plan") return <Plans />;
  if (card === "account") return <AccountCard />;
  // La búsqueda filtra las preguntas de esta ficha (ContentHeader.tsx).
  return <div className="ga-home-help ga-stack"><HelpContent part="contact" /></div>;
}

export default function GameAccessHub() {
  const { t } = useI18n();
  const open = useGameAccessCard();
  const name = useAccount()?.name.trim();
  const palette = usePaletteLook();
  const root = useRef<HTMLDivElement>(null);
  // La marca se traza como con un lápiz: cada línea de las letras, de principio a fin y en el orden de sus nodos, y el relleno
  // aparece al cerrar el contorno. Cada tres minutos se desdibuja en el orden inverso y se vuelve a trazar. Si la aplicación
  // pierde el foco, la animación se detiene; al volver, sigue.
  useGSAP(() => {
    const q = (selector: string) => [...(root.current?.querySelectorAll<SVGElement>(selector) ?? [])];
    const letters = q(".ga-hub-word-letter"), ghosts = q(".ga-hub-word-ghost"), guides = q(".ga-hub-word-guides line");
    if (!letters.length) return;
    const strokes = [...guides, ...letters, ...ghosts];
    const draw = (tl: gsap.core.Timeline, at: number) => {
      tl.fromTo(guides, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.2, stagger: 0.15, ease: "power1.inOut" }, at);
      tl.fromTo(letters, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2.8, stagger: 0.12, ease: "power1.inOut" }, at + 0.2);
      tl.fromTo(ghosts, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2.8, stagger: 0.12, ease: "power1.inOut" }, at + 0.3);
      tl.to(letters, { fillOpacity: 0.15, duration: 0.9, ease: "power1.out" }, at + 0.2 + 2.8 + 0.12 * (letters.length - 1) - 0.4);
    };
    const erase = (tl: gsap.core.Timeline, at: number) => {
      tl.to(letters, { fillOpacity: 0, duration: 0.5 }, at);
      // Al revés: la última letra primero, y cada línea se recoge desde su final hasta su principio.
      tl.to([...ghosts].reverse(), { strokeDashoffset: 1, duration: 2.2, stagger: 0.1, ease: "power1.inOut" }, at);
      tl.to([...letters].reverse(), { strokeDashoffset: 1, duration: 2.2, stagger: 0.1, ease: "power1.inOut" }, at + 0.1);
      tl.to([...guides].reverse(), { strokeDashoffset: 1, duration: 1, stagger: 0.1, ease: "power1.inOut" }, at + 2.4);
    };
    gsap.set(strokes, { strokeDashoffset: 1 });
    gsap.set(letters, { fillOpacity: 0 });
    const intro = gsap.timeline({ delay: 0.5 });
    draw(intro, 0);
    const cycle = gsap.timeline({ delay: 180, repeat: -1, repeatDelay: 170 });
    erase(cycle, 0);
    draw(cycle, 4);
    // Solo el ciclo que se repite se detiene sin foco; el primer trazo siempre se completa.
    const sync = () => { cycle.paused(!document.hasFocus()); };
    sync();
    window.addEventListener("focus", sync);
    window.addEventListener("blur", sync);
    return () => { window.removeEventListener("focus", sync); window.removeEventListener("blur", sync); };
  }, { scope: root });
  return <div ref={root} className="ga-hub">
    <GaSlantIndex artKey="game-access" open={open} onOpen={id => showGameAccessCard(id as GameAccessCard | null)} badge={<img className="ga-hub-logo" src="/brand/app-icon.png" alt="" draggable={false} />} intro={<>
      <h2 className="ga-hub-title">
        <span className="ga-hub-greet">{t("hubGreeting")}</span>
        <span className="ga-hub-brand" role="img" aria-label="Game Access"><BrandWord word="GAME" line={0} /><BrandWord word="ACCESS" line={1} /></span>
        {name ? <span className="ga-hub-who">{name}</span> : null}
      </h2>
      <p className="ga-hub-lead">{t("hubLead")}</p>
    </>} items={GAME_ACCESS_CARDS.map(id => ({
      id, icon: CARDS[id].icon, title: t(CARDS[id].title), text: t(CARDS[id].text), art: featureArt(CARDS[id].art), artFocus: featureArtFocus(CARDS[id].art), artPlace: featureArtPlace(CARDS[id].art), size: CARDS[id].size, tint: navColor(palette, PLACE[id]),
      content: <CardBody card={id} />,
    }))} />
  </div>;
}
