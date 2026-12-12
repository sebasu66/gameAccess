import { GaSettingRow, GaSettingsGroup, GaSettingsTable } from "./components/ga/SettingsTable";
import DigitalStorageSettings from "./DigitalStorageSettings";
import SteamSettings from "./SteamSettings";
import LanguageSwitch from "./LanguageSwitch";
import StartupSettings from "./StartupSettings";
import { useEffect, useRef, useState } from "react";
import CircularScrollbar from "./CircularScrollbar";
import PluginSettings from "./PluginSettings";
import AiSettings from "./AiSettings";
import McpSettings from "./McpSettings";
import { pollPluginRuntime } from "./catalog/PluginRuntime";
import { clearPluginSection, PLUGIN_SECTION_EVENT, pluginSection } from "./pluginNav";
import { createPortal } from "react-dom";
import BuildStamp from "./BuildStamp";
import { Settings, RotateCcw, Play } from "lucide-react";
import { useI18n } from "./i18n";
import GaScreen from "./components/ga/Screen";
import { GaStage } from "./components/ga/Stage";
import { featureArt } from "./components/ga/featureArt";
import { aiTabRequested, clearAiTabRequest, OPENROUTER_ENABLED } from "./aiConnection";
import { setAppScreen, useAppScreen } from "./appScreen";
import { DEFAULT_PIXEL_STYLE, loadPixelStyle, savePixelStyle, STYLE_RANGES, type StyleParam } from "./pixelStylePreferences";
import { GaButton, GaIconButton } from "./components/ga/Buttons";
import GameArtSettings from "./GameArtSettings";
import { ShowcaseEntry } from "./showcase/Showcase";
import PaletteSettings from "./navigation/PaletteSettings";
import { sectionTab, selectNavigationSection, selectNavigationTab, settingsTabIds, useNavigationSelection } from "./navigation/navigationSelection";
const copy = {
 es: { title: "Configuración", tabGames: "Juegos", tabStyle: "Apariencia", style: "Estilo de la aplicación", subtitle: "Juegos, descargas y apariencia", background: "Fondo", field: "Fondo de píxeles animado", fieldHint: "Apagado: fondo gris que toma el color del juego bajo el puntero.", buttons: "Botones principales", animation: "Animación de píxeles y logo", reset: "Restablecer estilo", replay: "Repetir apertura", saved: "Los cambios se guardan automáticamente.", spd: "Velocidad", cob: "Cobalto", blink: "Parpadeo", ovar: "Variación", oled: "Titileo", glass: "Vidrio", close: "Cerrar" },
 en: { title: "Settings", tabGames: "Games", tabStyle: "Appearance", style: "App appearance", subtitle: "Games, downloads and appearance", background: "Background", field: "Animated pixel background", fieldHint: "Off: grey background that takes the colour of the game under the pointer.", buttons: "Main app buttons", animation: "Pixel and logo animation", reset: "Reset appearance", replay: "Replay opening", saved: "Changes are saved automatically.", spd: "Speed", cob: "Cobalt", blink: "Blink", ovar: "Variation", oled: "Twinkle", glass: "Glass", close: "Close" },
};
/** The settings screen (docs/GUI_DESIGN.md §0b): chosen from the frame like the others, no close button. */
function SettingsScreen() {
 const { locale, t } = useI18n(); const c = copy[locale];
 const scrollRef = useRef<HTMLDivElement>(null);
 const navigation = useNavigationSelection();
 const selectedSection = navigation.settings;
 const [style, setStyle] = useState(loadPixelStyle);
 // One Plugins tab with a section per plugin; the on-screen list opens it on one of them (pluginNav.ts).
 const [pluginFocus, setPluginFocus] = useState(() => ({ id: pluginSection(), times: 0 }));
 const [aiFirst] = useState(aiTabRequested);
 useEffect(() => {
  clearAiTabRequest();
  // In the new shell the AI tab is in General: choose it there, in the sections panel.
  if (aiFirst) { selectNavigationSection("settings", "general"); selectNavigationTab("settings", "general", "ai"); }
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, []);
 useEffect(() => {
  void pollPluginRuntime();
  clearPluginSection();
  const open = () => { const id = pluginSection(); clearPluginSection(); setPluginFocus(current => ({ id, times: current.times + 1 })); };
  window.addEventListener(PLUGIN_SECTION_EVENT, open);
  return () => window.removeEventListener(PLUGIN_SECTION_EVENT, open);
 }, []);
 const update = (key: StyleParam, value: number) => { const next = { ...style, [key]: value }; setStyle(next); savePixelStyle(next); };
 const slider = (key: StyleParam) => <label className="ga-style-control" key={key} htmlFor={`ga-style-${key}`}><span>{c[key]}</span><output htmlFor={`ga-style-${key}`}>{style[key]}</output><input id={`ga-style-${key}`} type="range" tabIndex={-1} min={STYLE_RANGES[key][0]} max={STYLE_RANGES[key][1]} step={STYLE_RANGES[key][2]} value={style[key]} onChange={e => update(key, Number(e.target.value))} /></label>;
 const options = <><GaSettingRow label={t("language")}><LanguageSwitch /></GaSettingRow><StartupSettings /></>;
 const tabs = [
   { id: "games", label: c.tabGames, content: <DigitalStorageSettings /> },
   { id: "steam", label: t("steamTitle"), content: <SteamSettings /> },
   ...(OPENROUTER_ENABLED ? [{ id: "ai", label: t("aiTab"), content: <AiSettings /> }] : []),
   { id: "mcp", label: t("mcpTab"), content: <McpSettings /> },
   // The new shell puts language and start with Windows in General › Options (vault/Rediseño de navegación.md §2).
   { id: "options", label: t("navOptions"), content: options },
   // Apariencia: la paleta, el color de cada lugar del menú y el arte de los juegos, cada uno en su columna.
   // Escena (degradés por modo, figuras, palabra grande, variaciones) ya no está en la interfaz.
   { id: "style", label: t("navStyle"), content: <PaletteSettings /> },
   { id: "navColors", label: t("paletteNav"), content: <PaletteSettings part="nav" /> },
   { id: "gameArt", label: t("artGridTitle"), content: <GameArtSettings /> },
   { id: "showcase", label: t("showcaseTitle"), content: <ShowcaseEntry /> },
   { id: "legacyStyle", label: c.tabStyle, content: <>
    <fieldset><legend>{c.background}</legend><label className="ga-style-toggle"><input type="checkbox" tabIndex={-1} checked={style.field} onChange={e => { const next = { ...style, field: e.target.checked }; setStyle(next); savePixelStyle(next); }} />{c.field}</label>{style.field ? (["spd", "cob", "blink"] as StyleParam[]).map(slider) : <p className="ga-style-hint">{c.fieldHint}</p>}</fieldset>
    <fieldset><legend>{c.buttons}</legend>{(["ovar", "oled", "glass"] as StyleParam[]).map(slider)}</fieldset>
    <label className="ga-style-toggle"><input type="checkbox" tabIndex={-1} checked={style.animate} onChange={e => { const next = { ...style, animate: e.target.checked }; setStyle(next); savePixelStyle(next); }} />{c.animation}</label>
    <div className="ga-settings-screen-actions"><p>{c.saved}</p><div>
     <GaButton icon={<RotateCcw size={16} />} onClick={() => { const next = { ...DEFAULT_PIXEL_STYLE }; setStyle(next); savePixelStyle(next); }}>{c.reset}</GaButton>
     <GaButton icon={<Play size={16} />} onClick={() => { setAppScreen("games"); window.setTimeout(() => window.dispatchEvent(new Event("gameaccess:replay-logo")), 900); }}>{c.replay}</GaButton>
    </div></div>
   </> },
   { id: "plugins", label: t("pluginsTab"), content: <PluginSettings focus={pluginFocus.id} /> },
  ];
 const shown = settingsTabIds(selectedSection);
 const visibleTabs = tabs.filter(tab => shown.includes(tab.id));
  const wanted = selectedSection === "plugins" ? "plugins" : sectionTab(selectedSection, navigation.tabs);
 // Un enlace a una parte (IA, Steam…) la trae a la vista.
 useEffect(() => { if (wanted) document.querySelector(`.ga-settings-table [data-panel="${wanted}"]`)?.scrollIntoView?.({ block: "nearest" }); }, [wanted]);
 return <GaScreen id="ga-settings" mode="settings" title={c.title} subtitle={c.subtitle} className="ga-settings-screen">
  <GaStage art={featureArt("configuracion")}>
  <div className="ga-scroll-frame ga-settings-frame">
   <div ref={scrollRef} className="ga-settings-content ga-settings-screen-content">
    {selectedSection === "plugins" ? visibleTabs.map(tab => <div key={tab.id}>{tab.content}</div>) : <GaSettingsTable>
     {visibleTabs.map(tab => <GaSettingsGroup key={tab.id} id={tab.id} title={tab.label}>{tab.content}</GaSettingsGroup>)}
    </GaSettingsTable>}
    <BuildStamp />
   </div>
   <CircularScrollbar targetRef={scrollRef} label={c.title} />
  </div>
  </GaStage>
 </GaScreen>;
}
export default function AppSettings({ dockTarget = null }: { dockTarget?: HTMLElement | null }) {
 const { locale } = useI18n(); const c = copy[locale];
 const screen = useAppScreen();
 const button = <GaIconButton className="ga-settings-fab" icon={<Settings size={20} aria-hidden="true" />} label={c.title} pressed={screen === "settings"} onClick={() => setAppScreen("settings")} />;
 return <>
  {dockTarget ? createPortal(button, dockTarget) : button}
  {screen === "settings" ? <SettingsScreen /> : null}</>;
}
