import { useEffect, useRef, type CSSProperties } from "react";
import GaAccordion from "../components/ga/Accordion";
import { GaButton, GaClose } from "../components/ga/Buttons";
import { PlanLock } from "./pieces";
import { useI18n, type TranslationKey } from "../i18n";
import { NEW_COLLECTION_SECTION, type NavSection } from "./navigationTree";
import { collectionOfSection, findCollection } from "../collections/collections";
import { navRailIcon } from "./navRailIcons";
import "./rail-panel.css";

/** Un clip corto de cada página usándose (`assets/nav-previews/<sección>.mp4`); sin clip, va su dibujo. */
const CLIPS = import.meta.glob<string>("../assets/nav-previews/*.mp4", { eager: true, query: "?url", import: "default" });
const clipOf = (section: string): string | undefined => CLIPS[`../assets/nav-previews/${section.replace(":", "_")}.mp4`];

const INTROS: Readonly<Record<string, TranslationKey>> = {
  catalog: "navIntroCatalog", smartSearch: "navIntroSearch", aiSuggestions: "navIntroSuggestions", tasteProfile: "navIntroTaste", newGames: "navIntroNewGames",
  all: "navIntroGrid", decks: "navIntroDecks", hive: "navIntroHive",
  inventory: "navIntroInventory", downloads: "navIntroDownloads", space: "navIntroSpace",
  "col:incluida-rpg-miniaturas": "navIntroColMiniatures", "col:incluida-rpg-libreria": "navIntroColLibrary",
  "col:incluida-carreras": "navIntroColRacing", "col:incluida-doble-dial": "navIntroColDial",
};
/** El texto chico de cada categoría, debajo de su título. */
const ABOUT: Readonly<Record<string, TranslationKey>> = { play: "navAboutPlay", explore: "navAboutExplore", manage: "navAboutManage" };

/**
 * La segunda columna de la barra (Seba, 2026-12-13): se abre al tocar una categoría y muestra **sus subsecciones como
 * miniaturas** —una fila con la página en uso en chico, su nombre y una descripción corta; con el puntero encima el clip se anima sin cambiar de tamaño—. Arriba, el título y de qué se trata la
 * categoría; Jugar separa sus vistas de las colecciones en secciones plegables. La miniatura se aprieta para entrar. Se abre por encima del contenido, sin correrlo; los dibujos de la barra quedan como estaban.
 */
export default function RailPanel({ place, title, accent, sections, current, locked, reachable, onPick, onClose }: {
  place: string;
  title: TranslationKey;
  /** El color de la categoría, de la paleta. */
  accent: string;
  sections: readonly NavSection[];
  current?: string;
  locked: (section: string) => boolean;
  reachable: (section: string) => boolean;
  onPick: (section: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const card = ref.current?.querySelector<HTMLElement>('[aria-current="page"]') ?? ref.current?.querySelector<HTMLElement>(".ga-rail-card:not(:disabled)");
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest" });
  }, [title]);
  /** Solo la miniatura con el puntero (o el foco del teclado) encima corre su clip; las demás quedan en su primer cuadro. */
  const wake = (button: HTMLElement) => { void button.querySelector("video")?.play().catch(() => undefined); };
  const rest = (button: HTMLElement) => { const video = button.querySelector("video"); if (video) { video.pause(); video.currentTime = 0; } };
  const card = (section: NavSection) => {
    const name = section.text ?? t(section.label);
    const collectionId = collectionOfSection(section.id);
    const layout = collectionId && /^rpg$/i.test(name.trim()) ? findCollection(collectionId)?.layout : undefined;
    const rpgPreview = layout === "arco" ? "col:incluida-rpg-miniaturas" : layout === "estante" ? "col:incluida-rpg-libreria" : undefined;
    const clip = clipOf(section.id) ?? (rpgPreview ? clipOf(rpgPreview) : undefined);
    const out = locked(section.id);
    return <li key={section.id}>
      <button type="button" className="ga-rail-card" data-section={section.id} aria-current={section.id === current ? "page" : undefined}
        aria-label={name} disabled={!out && !reachable(section.id)} onClick={() => onPick(section.id)}
        onPointerEnter={event => wake(event.currentTarget)} onPointerLeave={event => rest(event.currentTarget)}
        onFocus={event => { if (event.currentTarget.matches(":focus-visible")) wake(event.currentTarget); }} onBlur={event => rest(event.currentTarget)}>
        <span className="ga-rail-text">
          <strong>{name}{out ? <PlanLock inline /> : null}</strong>
          <span className="ga-hint">{t(INTROS[section.id] ?? section.desc)}</span>
        </span>
        <span className="ga-rail-preview" aria-hidden="true">
          {/* Quieta en su primer cuadro y chica; con el puntero encima se anima solo esa sin cambiar de tamaño (Seba, 2026-12-15). */}
          {clip ? <video src={clip} loop muted playsInline preload="auto" tabIndex={-1} /> : navRailIcon(section.id)}
        </span>
      </button>
    </li>;
  };
  const cards = (list: readonly NavSection[]) => <ul className="ga-rail-cards">{list.map(card)}</ul>;
  const collection = (id: string) => id === NEW_COLLECTION_SECTION || id.startsWith("col:");
  const own = sections.filter(section => collection(section.id) && section.id !== NEW_COLLECTION_SECTION);
  return <section className="ga-rail-panel" ref={ref} aria-label={t(title)} style={{ "--ga-mode": accent, "--ga-mode-acc": accent } as CSSProperties}>
    <header className="ga-rail-panel-head">
      <h2 className="ga-heading">{t(title)}</h2>
      <GaClose small label={t("close")} onClick={onClose} />
    </header>
    <div className="ga-rail-panel-body">
      {ABOUT[place] ? <p className="ga-hint">{t(ABOUT[place])}</p> : null}
      {place !== "play" ? cards(sections) : <GaAccordion key={place} initial={current && collection(current) ? "collections" : "views"} items={[
        { id: "views", label: t("navPanelViews"), content: cards(sections.filter(section => !collection(section.id))) },
        { id: "collections", label: t("navPlayCollections"), content: <>
          {cards(own)}
          <GaButton variant="primary" disabled={!locked(NEW_COLLECTION_SECTION) && !reachable(NEW_COLLECTION_SECTION)} onClick={() => onPick(NEW_COLLECTION_SECTION)}>
            {t("navNewCollectionButton")}{locked(NEW_COLLECTION_SECTION) ? <PlanLock inline /> : null}
          </GaButton>
        </> },
      ]} />}
    </div>
  </section>;
}
