/**
 * La página de Game Access (docs/GUI_DESIGN.md §4.59, Seba 2026-11-30): una sola página para todo el
 * modo, con una grilla de fichas. La grilla navega y no muestra contenido; cada ficha se abre entera encima, sobre el
 * humo. Las ilustraciones van en `assets/revista/` (featureArt.ts).
 */
import type { ReactNode } from "react";
import { BookOpen, Check, Crown, Headset, Megaphone, MessageCircleQuestion, Sparkles, UserRound } from "lucide-react";
import AccountCard, { activatePlus, useAccount } from "./AccountCard";
import { HelpContent } from "./AppHelp";
import { AnnouncementBody, AnnouncementLine } from "./centralDialog/CentralDialogView";
import { useNews } from "./centralDialog/useAnnouncements";
import { GaArticleActions } from "./components/ga/ArticleActions";
import { GaButton } from "./components/ga/Buttons";
import { featureArt, type FeatureArtName } from "./components/ga/featureArt";
import { GaRelease } from "./components/ga/Changelog";
import { GaArticle, GaPoints, type GaArticleSize } from "./components/ga/Magazine";
import { GaNavCard, type GaNavCardTone } from "./components/ga/NavCard";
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

/** Cómo se ve cada ficha en la grilla; el orden es el de `GAME_ACCESS_CARDS`. */
const CARDS: Record<GameAccessCard, { title: TranslationKey; text: TranslationKey; tone: GaNavCardTone; art: FeatureArtName; icon: ReactNode; size: GaArticleSize }> = {
  faq: { title: "navFaq", text: "hubFaqText", tone: "amber", art: "faq", icon: <MessageCircleQuestion />, size: "regular" },
  news: { title: "navNews", text: "hubNewsText", tone: "rose", art: "novedades", icon: <Megaphone />, size: "regular" },
  support: { title: "navSupport", text: "hubSupportText", tone: "teal", art: "soporte", icon: <Headset />, size: "narrow" },
  account: { title: "navMyAccount", text: "hubAccountText", tone: "teal", art: "cuenta", icon: <UserRound />, size: "narrow" },
  plan: { title: "navSubscription", text: "hubPlanText", tone: "amber", art: "suscripcion", icon: <Crown />, size: "wide" },
  help: { title: "hubHelpTitle", text: "hubHelpText", tone: "rose", art: "ayuda", icon: <BookOpen />, size: "regular" },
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
    <div className="ga-plan-cards">
      <GaSliceCard className={`ga-plan-card is-base${plus ? "" : " is-current"}`} art={locale === "en" ? PLAN_ART.basic : PLAN_ART.base} title={t("navPlanBase")} titleId="ga-plan-base-title"
        footer={plus ? null : <span className="ga-plan-current">{t("planCurrent")}</span>}>
        <p className="ga-plan-lead">{t("planBaseLead")}</p>
        <ul className="ga-plan-list">{(["planBase1", "planBase2", "planBase3", "planBase4", "planBase5", "planBase6", "planBase7", "planBase8", "planBase9"] as const).map(key => <li key={key}><Check size={16} aria-hidden="true" />{t(key)}</li>)}</ul>
        <p className="ga-hint">{t("planBasePendingSources")}</p>
      </GaSliceCard>
      <GaSliceCard className={`ga-plan-card is-plus${plus ? " is-current" : ""}`} art={PLAN_ART.plus} title={t("navPlanPlus")} titleId="ga-plan-plus-title"
        footer={plus ? <span className="ga-plan-current">{t("planCurrent")}</span> : null}>
        <p className="ga-plan-lead">{t("planPlusLead")}</p>
        <ul className="ga-plan-list">{(["planPlus4", "planPlus7", "planPlus9", "planPlus5", "planPlus6", "planPlus2", "planPlus1", "planPlus3", "planPlus8"] as const).map(key => <li key={key}><Check size={16} aria-hidden="true" />{t(key)}</li>)}</ul>
        <p className="ga-hint">{t("planPlusPendingOptimization")}</p>
      </GaSliceCard>
    </div>
    <p>{t("planWebMore")}</p>
    {/* El botón de siempre: abre la ventana de PLUS, con el enlace a la web y el lugar para la llave. */}
    <GaArticleActions>
      <GaButton variant="primary" icon={<Sparkles size={16} aria-hidden="true" />} onClick={activatePlus}>{t(plus ? "planWebButton" : "homeActivatePlus")}</GaButton>
    </GaArticleActions>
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
  if (card === "help") return <Guides />;
  if (card === "plan") return <Plans />;
  if (card === "account") return <AccountCard />;
  // La búsqueda filtra las preguntas de esta ficha (ContentHeader.tsx).
  if (card === "faq") return <div className="ga-home-help ga-stack" data-ga-search-root><div data-no-autofocus><PageSearch section="support" /></div><HelpContent part="faq" /></div>;
  return <div className="ga-home-help ga-stack"><HelpContent part="contact" /></div>;
}

export default function GameAccessHub() {
  const { t } = useI18n();
  const open = useGameAccessCard();
  const name = useAccount()?.name.trim();
  const art = featureArt("centro");
  const card = open ? CARDS[open] : null;
  const cardArt = card ? featureArt(card.art) : undefined;
  return <div className="ga-hub">
    {art ? <img className="ga-hub-art" src={art} alt="" draggable={false} /> : null}
    <header className="ga-hub-head">
      <h2 className="ga-hub-title">{name ? t("hubTitleNamed", { name }) : t("hubTitle")}</h2>
      <p className="ga-hub-lead">{t("hubLead")}</p>
    </header>
    <div className="ga-hub-area">
      <ul className="ga-hub-grid">
        {GAME_ACCESS_CARDS.map(id => <li key={id} data-card={id}>
          <GaNavCard tone={CARDS[id].tone} icon={CARDS[id].icon} title={t(CARDS[id].title)} text={t(CARDS[id].text)} art={featureArt(CARDS[id].art)}
            onOpen={() => showGameAccessCard(id)} />
        </li>)}
      </ul>
    </div>
    {/* De fondo, la misma ilustración de la ficha, agrandada hacia la esquina; sin ella, su dibujo. */}
    {open && card ? <GaArticle key={open} title={t(card.title)} size={card.size} onClose={() => showGameAccessCard(null)}
      backdrop={cardArt ? <img src={cardArt} alt="" draggable={false} /> : <span className="ga-article-mark" data-tone={card.tone}>{card.icon}</span>}>
      <CardBody card={open} />
    </GaArticle> : null}
  </div>;
}
