import ActivityConsole from "./ActivityConsole";
import GaNotice from "./notice/GaNotice";
import AutoScrollbars from "./components/ga/AutoScrollbars";
import { startDownloadNotifications } from "./downloadNotifications";
import RenderProbe from "./RenderProbe";
import React from "react";
import ReactDOM from "react-dom/client";
import { isTauri } from "@tauri-apps/api/core";
import App from "./App";
import ActivationGate from "./ActivationGate";
import NativeAccessBoundary from "./NativeAccessBoundary";
import CatalogTabs from "./CatalogTabs";
import LibraryInputController, { captureLibraryUiState } from "./LibraryInputController";
import RuntimeGate from "./RuntimeGate";
import UpdateGate from "./UpdateGate";
import CentralDialogView from "./centralDialog/CentralDialogView";
import { useAnnouncements } from "./centralDialog/useAnnouncements";
import { setAppScreen } from "./appScreen";
import { bigPictureActive } from "./bigPicture";
import { opensOn, startScreenUsed } from "./startupPreferences";
import { useOpeningSettled } from "./centralDialog/openingSettled";
import { runStartupPreparation } from "./centralDialog/catalogTask";
import { reportFrontendAlive } from "./appAlive";
import BackendStatus from "./BackendStatus";
import PremiumEntry from "./PremiumEntry";
import { startModalStack } from "./modalStack";
import { startSingleAccordion } from "./singleAccordion";
import { startPlusLook } from "./plusLook";
import { startUiScale } from "./uiScale";
import { seedDemoActivity } from "./devDemo/demoActivity";
import { seedTasteDemo } from "./devDemo/tasteDemo";
import { trackAppVersion } from "./releaseNotes";
import { repairShortcutIcons } from "./shortcutIcons";
import { startSteamGuide } from "./steamGuide";
import { holdStartup } from "./centralDialog/startupSettled";
import { startSmokeStage } from "./components/ga/smokeStage";
import { startMcpBridge } from "./mcp/bridge";
import { startPresence } from "./presence";
import { loadGallery } from "./collections/gallery";
import { addIncludedCollections } from "./collections/included";
import { startExternalLinks } from "./externalLinks";
import McpWorking from "./mcp/McpWorking";
import SetupCompanion from "./integration/SetupCompanion";
import AccessPass, { AccountBadge } from "./AccessPass";
import { PluginIndicator } from "./PluginIndicator";
import PixelAppearance from "./PixelAppearance";
import AmbientBackground from "./AmbientBackground";
import GameLibraryManager from "./library-manager/GameLibraryManager";
import IconSheet from "./components/ga/IconSheet";
import FigureStageDemo from "./collections/FigureStageDemo";
import { libraryDemo } from "./libraryScan";
import WindowChrome from "./WindowChrome";
import KidScreen from "./KidScreen";
import { readKidSession, type KidSession } from "./kidMode";
import ParentKeyDialog from "./ParentKeyDialog";
import { startLocalAutomation } from "./automation";
import { getCatalogMode, setCatalogMode, type CatalogMode } from "./catalogMode";
import { narrate, startClientErrorReporting, startNarrationSession } from "./narrationLog";
import { setAppLocale, translate, useI18n } from "./i18n";
import "./motion/game-pause.css";
import "./templates/base.css";
import "./templates/flavor-terminal.css";
import "./templates/flavor-1.css";
import "./templates/flavor-2.css";
import "./templates/flavor-3.css";
import "./templates/flavor-4.css";
import "./styles.css";

// The browser's own right-click menu (reload, inspect…) is not part of the app; text fields keep it for copy and paste.
document.addEventListener("contextmenu", event => {
  if (!(event.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable='true']")) event.preventDefault();
});
import "./session.css";
import "./experience.css";
import "./polish.css";
import "./library-room.css";
import "./download-manager.css";
import "./bootstrap.css";

import "./catalog-tabs.css";
import "./library-input-controller.css";
import "./activation.css";
import "./splash-screen.css";
import "./library-sections.css";
import "./i18n.css";
import "./gameaccess-theme.css";
import "./dock.css";
import "./filter-wizard.css";
import "./tabs.css";
import "./pixel-appearance.css";
import "./utility-controls.css";
import "./library-manager/library-manager.css";
import "./ga-design.css";
import "./components/ga/content.css";
// Every scrollbar of the app, and the round handle's own classes, with the rest of the general template (§4.51):
// a view that scrolls gets the app's bar without mounting anything (Seba, 2026-11-19).
import "./components/ga/scrollbars.css";
import "./circle-scrollbar.css";

// Suppress WebView's browser menu in the native client. Keep propagation so
// game cards can still open the application's own context menu.
if (isTauri()) {
  const suppressBrowserMenu = (event: MouseEvent) => event.preventDefault();
  document.addEventListener("contextmenu", suppressBrowserMenu, true);
  import.meta.hot?.dispose(() => document.removeEventListener("contextmenu", suppressBrowserMenu, true));
}

// The desktop library currently exposes only Digital. Migrate saved source
// selections so a hidden legacy tab cannot leave the catalog in another mode.
setCatalogMode("digital");

class AppCrashBoundary extends React.Component<React.PropsWithChildren, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("gameAccess UI crash", error, info);
    void narrate(`The front end crashed: ${error.message || "unknown UI error"}. React component stack: ${info.componentStack || "unavailable"}`, { area: "ERROR", level: "ERROR" });
  }
  render() {
    if (this.state.error) return <main className="runtime-gate"><section className="runtime-gate-card crash-card"><span className="eyebrow">{translate("crashEyebrow")}</span><h1>{translate("crashTitle")}</h1><p>{this.state.error.message || translate("crashUnexpected")}</p><button type="button" className="primary" onClick={() => window.location.reload()}>{translate("retry")}</button></section></main>;
    return this.props.children;
  }
}

function CatalogShell() {
  const { t } = useI18n();
  const [actionsTarget, setActionsTarget] = React.useState<HTMLDivElement | null>(null);
  const [dockTarget, setDockTarget] = React.useState<HTMLDivElement | null>(null);
  const [mode, setMode] = React.useState<CatalogMode>(() => getCatalogMode());
  // The catalog database is in place before the library opens (the central dialog appears only if it has to be
  // installed); the news arrive afterwards, as a task of the Activity panel.
  const [prepared, setPrepared] = React.useState(false);
  React.useEffect(() => { const preparing = runStartupPreparation(); holdStartup(preparing); void preparing.finally(() => setPrepared(true)); repairShortcutIcons(); trackAppVersion(); seedDemoActivity(); }, []);
  useAnnouncements(prepared);
  // Home is where a new install opens, with the welcome (Settings › Appearance chooses another screen), once the
  // opening has ended: a change of mode under the logo animation would run behind it.
  const openingSettled = useOpeningSettled();
  // La pantalla de arranque ya está puesta desde el primer cuadro (appScreen.ts): acá solo se la marca como usada,
  // para que un remontaje no vuelva a ella, y se sale de Inicio si la aplicación abrió en Big Picture.
  React.useEffect(() => {
    if (!prepared || !openingSettled || !opensOn("home")) return;
    startScreenUsed("home");
    if (bigPictureActive()) setAppScreen("games");
  }, [prepared, openingSettled]);
  const changeMode = React.useCallback((next: CatalogMode) => {
    if (next === mode) return;
    captureLibraryUiState(mode);
    void narrate(`Switching catalog view from ${mode} to ${next}. This changes which availability rules are used.`, { area: "CATALOG" });
    setCatalogMode(next);
    setMode(next);
  }, [mode]);
  return <>
    <LibraryInputController mode={mode} onModeChange={changeMode} />
    <PluginIndicator /><div className="catalog-bottom-actions" role="toolbar" aria-label={t("catalogActions")}><div className="ga-footer-left"><BackendStatus /><AccessPass /><AccountBadge /><PremiumEntry /></div><div className="catalog-scroll-action" ref={setActionsTarget} /><div className="ga-dock" ref={setDockTarget} role="group" aria-label={t("catalogActions")} /></div>
    {prepared ? <RenderProbe id="App"><App key={mode} actionsTarget={actionsTarget} dockTarget={dockTarget} catalogNavigation={<CatalogTabs mode={mode} onChange={changeMode} />} /></RenderProbe> : null}
  </>;
}

startClientErrorReporting();
startDownloadNotifications();
// The player's own AI (Settings › AI clients): the window answers what it asks (mcp/bridge.ts).
startMcpBridge();
// Counted by the owner's panel as open (presence.ts).
if (isTauri()) startPresence();
startModalStack();
startSingleAccordion();
startPlusLook();
if (isTauri()) startUiScale();
void startSteamGuide();
startSmokeStage();
void startNarrationSession(import.meta.env.VITE_BUILD_TIMESTAMP ?? "", getCatalogMode());

const root = document.getElementById("root");
if (!root) throw new Error("gameAccess root element is missing");

// A sample child for design work in the browser (`?kidDemo=1`, dev builds only).
const demoKid = (): KidSession | null => import.meta.env.DEV && new URLSearchParams(window.location.search).has("kidDemo") ? {
  kid: { name: "Juan", sid: "", enabled: true, dailyMinutes: 60, weekdays: "16-20", weekend: "10-21", language: "es",
    games: ([[620, "Portal 2"], [413150, "Stardew Valley"], [881100, "Noita"], [1145360, "Hades"], [1942280, "Brotato"], [367520, "Hollow Knight"], [504230, "Celeste"],
      [105600, "Terraria"], [250900, "The Binding of Isaac: Rebirth"], [1794680, "Vampire Survivors"], [-1, "Roblox"], [646570, "Slay the Spire"]] as const)
      .map(([appId, name], index) => ({ appId, name, folder: "", executable: "", arguments: [], steam: appId > 0, featured: index === 3 || index === 7, steamAccount: appId > 0 ? "cuenta_demo" : "" })) },
  playedSeconds: 1500, remainingSeconds: 2100, playing: null, timeUp: new URLSearchParams(window.location.search).has("timeUp"), recent: [413150],
} : null;

// A child's Windows account (kidMode.ts) gets only its games, in big picture mode, and nothing else of the app.
void (libraryDemo() ? Promise.resolve(null) : readKidSession()).then(session => session ?? demoKid()).then(kid => loadGallery().then(() => kid)).then(kid => {
  // Web links open the browser (externalLinks.ts), never from a child's account, where Game Access is the whole desktop.
  if (!kid) { startExternalLinks(); addIncludedCollections(); }
  if (kid) {
    // The adult's Game Access language (Seba, 2026-10-31), not the child's Windows one.
    if (kid.kid.language === "es" || kid.kid.language === "en") setAppLocale(kid.kid.language);
    ReactDOM.createRoot(root).render(<><KidScreen initial={kid} demo={!kid.kid.sid} /><GaNotice /></>);
  } else if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("iconDemo")) {
    // The icon set, whole, for design work in the browser (components/ga/IconSheet.tsx).
    ReactDOM.createRoot(root).render(<IconSheet />);
  } else if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("figureDemo")) {
    // El escenario del personaje solo, rescatado de la navegación vieja (collections/FigureStage.tsx).
    ReactDOM.createRoot(root).render(<FigureStageDemo />);
  } else if (libraryDemo()) {
    // `embedded`, as the app renders it (Seba, 2026-11-19): the Manager is a tab of Library, beside Accounts and
    // Space, so it has no title bar and no back button of its own. The standalone preview showed one and misled.
    ReactDOM.createRoot(root).render(<><GameLibraryManager embedded onClose={() => undefined} /><GaNotice /></>);
  } else ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <WindowChrome /><PixelAppearance /><AmbientBackground /><ActivityConsole /><GaNotice /><McpWorking /><SetupCompanion /><AutoScrollbars /><ParentKeyDialog /><CentralDialogView /><NativeAccessBoundary />
      <AppCrashBoundary><UpdateGate><ActivationGate><RuntimeGate><CatalogShell /></RuntimeGate></ActivationGate></UpdateGate></AppCrashBoundary>
    </React.StrictMode>,
  );
});

// Browser preview only (`?tasteDemo=1`): sample taste data for the profile page (devDemo/tasteDemo.ts).
seedTasteDemo();
void startLocalAutomation();
// The native watchdog installs a pending update by itself if the interface never gets this far.
reportFrontendAlive();
