import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ACTIVATION_CHANGED_EVENT, getActivationTier } from "../activation";
import { useNews } from "../centralDialog/useAnnouncements";
import { useAppScreen, setAppScreen } from "../appScreen";
import ActivityPanel from "../activity/ActivityPanel";
import { openArea, openSection, useGameSection } from "../gameArea";
import { useI18n } from "../i18n";
import { type NavigationPlaceId } from "./navigationTree";
import { CATALOG_ON_HOME, getNavigationSelection, selectNavigationTab, newsDestination, selectNavigationSection, shellMode, useNavigationSelection } from "./navigationSelection";
import { OPEN_NEWS_EVENT } from "../newDownloads";
import { PLUGIN_SECTION_EVENT } from "../pluginNav";
import StatusBar from "./StatusBar";
import SceneNavigation from "./SceneNavigation";
import FrameTools, { type FrameTool } from "../components/ga/FrameTools";
import FrameModes from "../components/ga/FrameModes";
import SliceLayer from "./SliceLayer";
import ModeSlice from "./ModeSlice";
import { hasSlice, openSlice, useOpenSlice } from "./sliceNav";
import SceneContentTitle from "./SceneContentTitle";
import ContentHeader from "./ContentHeader";
import SceneModeDock from "./SceneModeDock";
import SceneActivityFrame from "./SceneActivityFrame";
import { useSceneModeExit } from "./useSceneModeExit";
import { useSideDrawer } from "./sideDrawer";
import { useActivityFold } from "./activityFold";
import { applyShellLook, clearShellLook, currentCssValue, useShellLook } from "./shellLook";
import "./navigation-shell.css";
import "../templates/scene-fonts.css";
import "./scene-frame.css";
import "./slice-nav.css";
import planBadgeBase from "../assets/plans/plan-badge-base.webp";
import planBadgePlus from "../assets/plans/plan-badge-plus.webp";
import planBadgeBasic from "../assets/plans/plan-badge-basic.webp";

/**
 * Abrir un lugar del árbol: los cuatro modos por verbo (§3d) y los dos secundarios de la botonera. Cada uno lleva a
 * la pantalla que ya existe; lo que cambió es cómo se llama y dónde se elige, no qué dibuja.
 */
function openMode(place: NavigationPlaceId) {
  const chosen = getNavigationSelection()[place];
  openExistingSection(place, chosen);
}

/** La sección por la que entra cada modo cuando todavía no se eligió una. */
const FIRST_SECTION: Record<NavigationPlaceId, string> = {
  explore: "catalog", play: "all", manage: "inventory", parental: "kidsGames", gameAccess: "news", settings: "general",
};

function openExistingSection(place: NavigationPlaceId, section: string) {
  selectNavigationSection(place, section || FIRST_SECTION[place]);
  if (place === "play") openSection("play");
  else if (place === "manage") openSection(section === "downloads" ? "downloads" : "manager");
  else if (place === "explore" && (CATALOG_ON_HOME as readonly string[]).includes(section)) setAppScreen("home");
  // Las sugerencias y los juegos nuevos los sigue dibujando la pantalla Home (HomeScreen.tsx), de parte de Explorar.
  else if (place === "explore") openSection("catalog");
  else if (place === "parental") setAppScreen("kids");
  else if (place === "gameAccess") setAppScreen("home");
  else setAppScreen("settings");
}

/**
 * Lo secundario, desde la botonera del marco (§3b). Por ahora abre el destino que ya existe; P8 los pasa a `GaSmoke`.
 */
function openTool(tool: FrameTool) {
  if (tool === "settings") { openMode("settings"); return; }
  const section = tool === "help" ? "support" : tool === "account" ? "subscription" : "news";
  openExistingSection("gameAccess", section);
  if (tool === "account") selectNavigationTab("gameAccess", "subscription", "account");
}

/** Something outside the plan was asked for: Game Access › Subscription › Plan. */
export function openPlans() {
  openExistingSection("gameAccess", "subscription");
  selectNavigationTab("gameAccess", "subscription", "plan");
}

/** Las secciones que ya tienen a dónde ir: las de Explorar que no dibuja Home todavía son las únicas que faltan. */
const reachable = (place: NavigationPlaceId, section: string) => place !== "explore"
  || section === "catalog" || (CATALOG_ON_HOME as readonly string[]).includes(section);

/** Four zones around the existing screens while their sections move into the new hierarchy. */
export default function NavigationShell() {
  const { locale, t } = useI18n(); // In English the free plan is BASIC (its own badge).
  const screen = useAppScreen();
  const gameSection = useGameSection();
  const { unread } = useNews();
  const navigationSelection = useNavigationSelection();
  const [tier, setTier] = useState(getActivationTier);
  const mode = shellMode(screen, gameSection?.area, navigationSelection.homeMode, gameSection?.section);
  const shellRef = useRef<HTMLDivElement>(null);
  // El shell viejo solo entiende los cuatro modos; en lo secundario se queda con el último que hubo.
  const barMode = hasSlice(mode) ? mode : "explore";
  const changeMode = useSceneModeExit(shellRef, barMode, openMode);
  const drawer = useSideDrawer();
  const activity = useActivityFold();
  /**
   * Opening a section of the library is not one step: the Manager, for one, first puts the games screen back and only
   * then turns itself on, and in between `useGameSection` reads «Play», so the menu's selection travelled up to Jugar
   * and came back down (Seba, 2026-11-19). The section asked for wins until the app agrees, or a moment at most.
   */
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    if (!asked) return;
    if (gameSection?.section === asked) { setAsked(null); return; }
    const timer = window.setTimeout(() => setAsked(null), 900);
    return () => window.clearTimeout(timer);
  }, [asked, gameSection?.section]);
  // En Administrar la sección la manda la pantalla que está puesta; en los demás lugares, lo último elegido.
  const selectedSection = mode === "manage" ? (asked ?? (gameSection?.section === "downloads" ? "downloads" : navigationSelection.manage === "space" ? "space" : "inventory"))
    : mode === "explore" && screen !== "home" ? "catalog"
    : navigationSelection[mode];
  // Navegación por tiras: `null` mientras las cuatro tiras son toda la pantalla (vault/Navegación por tiras.md §3).
  const slice = useOpenSlice();
  // P2 hace Ajustes sola; los demás modos siguen con el menú de hoy hasta P3.
  const onSlice = slice !== null && hasSlice(mode);
  const look = useShellLook();
  // The style's choices that CSS cannot test by value (a pattern, an icon fill) become attributes the screen layer selects.
  const [looks, setLooks] = useState<Record<string, string>>({});
  useLayoutEffect(() => {
    applyShellLook(look);
    setLooks({ "data-rail-graphic": currentCssValue("--ga-nav-rail-graphic"), "data-icon-fill": currentCssValue("--ga-nav-icon-fill"), "data-button-fill": currentCssValue("--ga-nav-button-fill") });
  }, [look]);
  useEffect(() => () => clearShellLook(), []);
  // The content zone is outside the shell's layer: the mode goes on the page so the zone takes its colour too (§4.3).
  // Set and removed in the same effect: with two, a remount (hot reload) could run the removal after the setting and
  // leave the content zone without its mode colour (the running stage of a download lost its fill).
  useLayoutEffect(() => {
    document.documentElement.dataset.gaNavMode = mode;
    return () => { delete document.documentElement.dataset.gaNavMode; };
  }, [mode]);
  // Con la tira en la columna 1 el contenido empieza en otro lado: la hoja de las tiras lo recalcula desde acá.
  useLayoutEffect(() => {
    if (!onSlice) return;
    document.documentElement.dataset.gaSlice = "column";
    return () => { delete document.documentElement.dataset.gaSlice; };
  }, [onSlice]);

  useEffect(() => {
    document.documentElement.classList.add("ga-navigation-shell");
    const updateTier = () => setTier(getActivationTier());
    window.addEventListener(ACTIVATION_CHANGED_EVENT, updateTier);
    return () => {
      document.documentElement.classList.remove("ga-navigation-shell");
      window.removeEventListener(ACTIVATION_CHANGED_EVENT, updateTier);
    };
  }, []);

  useEffect(() => {
    const showPlugins = () => selectNavigationSection("settings", "plugins");
    // A notice or an Activity entry opens a news item (newDownloads.ts goes to Home): new downloads are Catalog's.
    const showNews = (event: Event) => { const to = newsDestination(String((event as CustomEvent<string>).detail ?? "")); selectNavigationSection(to.mode, to.section); };
    window.addEventListener(PLUGIN_SECTION_EVENT, showPlugins);
    window.addEventListener(OPEN_NEWS_EVENT, showNews);
    return () => { window.removeEventListener(PLUGIN_SECTION_EVENT, showPlugins); window.removeEventListener(OPEN_NEWS_EVENT, showNews); };
  }, []);

  // Las cuatro tiras: mientras están, no se muestran ni el contenido ni la actividad (§3.1).
  if (slice === null) return <div className="ga-nav-shell" ref={shellRef} data-mode={mode} {...looks}>
    <FrameTools onOpen={openTool} />
    <FrameModes mode={null} section="" canOpen={() => true}
      onMode={chosen => { openSlice(chosen); openMode(chosen); }} onSection={() => undefined} />
    <SliceLayer onOpen={chosen => { openSlice(chosen); openMode(chosen); }} />
    <StatusBar />
  </div>;

  return <div className="ga-nav-shell" ref={shellRef} data-mode={mode} {...looks}>
    <FrameTools onOpen={openTool} />
    {/* La botonera de abajo (§3d): inicio, jugar, el menú de la pantalla y Big Picture, siempre las mismas cuatro. */}
    <FrameModes mode={mode} section={selectedSection} canOpen={chosen => reachable(mode, chosen)}
      onMode={chosen => { openSlice(chosen); openMode(chosen); }}
      onSection={chosen => { setAsked(chosen); openExistingSection(mode, chosen); }} />
    {onSlice && hasSlice(mode) ? <ModeSlice mode={mode} selected={selectedSection} reachable={section => reachable(mode, section)}
      onOpen={section => { setAsked(section); openExistingSection(mode, section); }} onLocked={openPlans} />
      : <SceneNavigation mode={barMode} selected={selectedSection} reachable={section => reachable(mode, section)} onOpen={section => { drawer.chosen(); setAsked(section); openExistingSection(mode, section); }} onLocked={openPlans} />}
    {/* The left column's drawer tab (sideDrawer.ts): folds and unfolds it by hand. */}
    {onSlice ? null : <button type="button" className="ga-nav-drawer-tab" aria-expanded={drawer.state !== "closed"} aria-label={t(drawer.state === "closed" ? "navDrawerOpen" : "navDrawerClose")}
      title={t(drawer.state === "closed" ? "navDrawerOpen" : "navDrawerClose")} onClick={drawer.toggle}><ChevronLeft aria-hidden="true" /></button>}
    {/* The plan, always in sight: at the first column's top right, or at the content's when that column is folded away. */}
    <button type="button" className={tier ? "ga-scene-plan is-plus" : "ga-scene-plan"} onClick={openPlans} aria-label={`${t("navSumPlan")}: ${t(tier ? "navPlanPlus" : "navPlanBase")}`} title={t("navMyPlan")}><img src={tier ? planBadgePlus : locale === "en" ? planBadgeBasic : planBadgeBase} alt="" draggable={false} /></button>
    <ContentHeader section={selectedSection} plan={t(tier ? "navPlanPlus" : "navPlanBase")} unread={unread} />
    <SceneContentTitle mode={barMode} section={selectedSection} onLocked={openPlans} />
    {onSlice ? null : <SceneModeDock mode={barMode} onOpen={changeMode} />}
    <aside className="ga-nav-activity" aria-label={t("processesTitle")}>
      <SceneActivityFrame />
      <div className="ga-nav-activity-scroll"><ActivityPanel /></div>
    </aside>
    {/* The activity column's handle (activityFold.ts): folds it out to the right and back. */}
    {activity.fits ? <button type="button" className="ga-nav-activity-tab" aria-expanded={!activity.folded} aria-label={t(activity.folded ? "navActivityOpen" : "navActivityClose")}
      title={t(activity.folded ? "navActivityOpen" : "navActivityClose")} onClick={activity.toggle}><ChevronRight aria-hidden="true" /></button> : null}
    <StatusBar />
  </div>;
}
