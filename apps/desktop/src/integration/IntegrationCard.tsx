/**
 * The first section of the Game Access page (docs/GUI_DESIGN.md §4.63): a short guided setup, every step optional. The page
 * already welcomes the player, so this only does things: link the Steam accounts, find the games of this PC, say where
 * everything is. The companion (SetupCompanion.tsx) comments on each step, floating beside it and pointing at what each step asks (`data-guide`). Steps 1 and 2 are the app's own screens (AccountLibraries and the Library Manager's ImportWizard).
 */
import { useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, ScanSearch } from "lucide-react";
import AccountLibraries from "../AccountLibraries";
import { setAppScreen } from "../appScreen";
import { GaButton } from "../components/ga/Buttons";
import { openSection } from "../gameArea";
import { useI18n, type TranslationKey } from "../i18n";
import { copy } from "../library-manager/copy";
import { ImportWizard } from "../library-manager/ImportWizard";
import { scanLibrary, useLibraryScan } from "../libraryScan";
import { selectNavigationSection } from "../navigation/navigationSelection";
import type { CatalogGame } from "../types";
import { SETUP_STEPS, showSetupStep, useSetupMarks, useSetupStep, type SetupStep } from "./integrationState";
import "./integration.css";

const NAMES: Record<SetupStep, TranslationKey> = { steam: "setupStepSteam", games: "setupStepGames", move: "setupStepMove", done: "setupStepDone" };

const openSettings = () => { selectNavigationSection("settings", "general"); setAppScreen("settings"); };
const openTaste = () => { selectNavigationSection("explore", "tasteProfile"); setAppScreen("home"); };
const goPlay = () => { setAppScreen("games"); openSection("play"); };

const PLACES: ReadonlyArray<{ name: TranslationKey; text: TranslationKey; go: () => void }> = [
  { name: "navModePlay", text: "setupPlayText", go: goPlay },
  { name: "navModeExplore", text: "setupExploreText", go: () => { setAppScreen("games"); openSection("catalog"); } },
  { name: "navModeManage", text: "setupManageText", go: () => { setAppScreen("games"); openSection("manager"); } },
  { name: "navModeSettings", text: "setupSettingsText", go: openSettings },
];

export default function IntegrationCard({ games = [] }: { games?: CatalogGame[] }) {
  const { t, locale } = useI18n();
  const step = useSetupStep();
  const marks = useSetupMarks();
  const scan = useLibraryScan();
  /** Leaving step 1 while a Steam sign-in is awaited would drop it. */
  const [linking, setLinking] = useState(false);
  const [searching, setSearching] = useState(false);
  const at = SETUP_STEPS.indexOf(step);
  const installed = scan.games.filter(game => game.installed).length;

  return <div className="ga-setup ga-stack">
    <ol className="ga-setup-steps">
      {SETUP_STEPS.map((id, index) => <li key={id}>
        <GaButton variant={id === step ? "primary" : "secondary"} aria-current={id === step ? "step" : undefined} disabled={linking} onClick={() => showSetupStep(id)}>{index + 1}. {t(NAMES[id])}</GaButton>
      </li>)}
    </ol>
    {step === "steam" ? <AccountLibraries onState={state => setLinking(state.linking)} />
      : step === "games" ? <div className="ga-stack">
        <p>{t("setupGamesText")}</p>
        {marks.games ? <p className="ga-status is-ok" role="status">{t("setupGamesDone")}</p> : null}
        <div className="ga-actions">
          <GaButton data-guide="games" variant="primary" icon={<ScanSearch size={16} aria-hidden="true" />} onClick={() => setSearching(true)}>{t(marks.games ? "setupSearchAgain" : "setupSearch")}</GaButton>
        </div>
      </div>
        : step === "move" ? <ul className="ga-setup-places" data-guide="move">
          {PLACES.map(place => <li key={place.name}>
            <b className="ga-heading">{t(place.name)}</b>
            <p>{t(place.text)}</p>
            <GaButton onClick={place.go}>{t("setupGo")}</GaButton>
          </li>)}
        </ul>
          : <div className="ga-stack">
            <p>{t("setupDoneText", { n: installed })}</p>
            <p className="ga-hint">{t("setupTasteText")}</p>
            <div className="ga-actions">
              <GaButton data-guide="done" variant="primary" onClick={goPlay}>{t("setupGoPlay")}</GaButton>
              <GaButton onClick={openTaste}>{t("navTasteProfile")}</GaButton>
            </div>
          </div>}
    <div className="ga-actions ga-actions-end">
      {at > 0 ? <GaButton icon={<ArrowLeft size={16} aria-hidden="true" />} disabled={linking} onClick={() => showSetupStep(SETUP_STEPS[at - 1])}>{t("back")}</GaButton> : null}
      {at < SETUP_STEPS.length - 1 ? <GaButton icon={<ArrowRight size={16} aria-hidden="true" />} disabled={linking} onClick={() => showSetupStep(SETUP_STEPS[at + 1])}>{t("setupNext")}</GaButton> : null}
    </div>
    {searching && typeof document !== "undefined" ? createPortal(<ImportWizard catalog={games} c={copy[locale] ?? copy.es} onClose={imported => {
      setSearching(false);
      if (imported) void scanLibrary();
    }} />, document.body) : null}
  </div>;
}
