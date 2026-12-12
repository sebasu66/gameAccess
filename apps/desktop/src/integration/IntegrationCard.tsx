/**
 * The first section of the Game Access page (docs/GUI_DESIGN.md §4.63): a guide, every step optional. It does nothing by
 * itself (Seba, 2026-12-10): each step says whether it is done and takes the player to where it is done —the accounts and
 * the import live in the Library Manager—. The companion (SetupCompanion.tsx) comments on each step, floating beside it and
 * pointing at what each step asks (`data-guide`).
 */
import { ArrowLeft, ArrowRight, Check, ScanSearch, Users } from "lucide-react";
import { setAppScreen } from "../appScreen";
import { GaButton } from "../components/ga/Buttons";
import { openSection } from "../gameArea";
import { useI18n, type TranslationKey } from "../i18n";
import { requestManagerView } from "../library-manager/managerRequest";
import { useLibraryScan } from "../libraryScan";
import { selectNavigationSection, selectNavigationTab } from "../navigation/navigationSelection";
import { SETUP_STEPS, showSetupStep, useSetupMarks, useSetupStep, type SetupStep } from "./integrationState";
import "./integration.css";

const NAMES: Record<SetupStep, TranslationKey> = { steam: "setupStepSteam", games: "setupStepGames", move: "setupStepMove", done: "setupStepDone" };

const openSettings = () => { selectNavigationSection("settings", "general"); setAppScreen("settings"); };
const openTaste = () => { selectNavigationSection("explore", "tasteProfile"); setAppScreen("home"); };
const goPlay = () => { setAppScreen("games"); openSection("play"); };
const openInventory = (tab: "games" | "accounts") => {
  selectNavigationSection("manage", "inventory");
  selectNavigationTab("manage", "inventory", tab);
  setAppScreen("games");
  openSection("manager");
};
const openImport = () => { requestManagerView({ import: true }); openInventory("games"); };

/** The two steps that get done somewhere else: what each says, done or not, and the way there. */
const TASKS = {
  steam: { text: "setupSteamText", done: "setupSteamDone", pending: "setupSteamPending", action: "setupGoAccounts", icon: Users, go: () => openInventory("accounts") },
  games: { text: "setupGamesText", done: "setupGamesDone", pending: "setupGamesPending", action: "setupGoImport", icon: ScanSearch, go: openImport },
} as const;

const PLACES: ReadonlyArray<{ name: TranslationKey; text: TranslationKey; go: () => void }> = [
  { name: "navModePlay", text: "setupPlayText", go: goPlay },
  { name: "navModeExplore", text: "setupExploreText", go: () => { setAppScreen("games"); openSection("catalog"); } },
  { name: "navModeManage", text: "setupManageText", go: () => { setAppScreen("games"); openSection("manager"); } },
  { name: "navModeSettings", text: "setupSettingsText", go: openSettings },
];

export default function IntegrationCard() {
  const { t } = useI18n();
  const step = useSetupStep();
  const marks = useSetupMarks();
  const scan = useLibraryScan();
  const at = SETUP_STEPS.indexOf(step);
  const installed = scan.games.filter(game => game.installed).length;
  const task = step === "steam" || step === "games" ? TASKS[step] : null;
  const done = (step === "steam" || step === "games") && Boolean(marks[step]);

  return <div className="ga-setup ga-stack">
    <ol className="ga-setup-steps">
      {SETUP_STEPS.map((id, index) => <li key={id}>
        <GaButton variant={id === step ? "primary" : "secondary"} aria-current={id === step ? "step" : undefined} icon={(id === "steam" || id === "games") && marks[id] ? <Check size={16} aria-label={t("setupStepOk")} /> : undefined} onClick={() => showSetupStep(id)}>{index + 1}. {t(NAMES[id])}</GaButton>
      </li>)}
    </ol>
    {task ? <div className="ga-stack">
        <p className={`ga-status ${done ? "is-ok" : "is-warn"}`} role="status">{t(done ? task.done : task.pending)}</p>
        <p>{t(task.text)}</p>
        <div className="ga-actions">
          <GaButton data-guide={step} variant="primary" icon={<task.icon size={16} aria-hidden="true" />} onClick={task.go}>{t(task.action)}</GaButton>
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
      {at > 0 ? <GaButton icon={<ArrowLeft size={16} aria-hidden="true" />} onClick={() => showSetupStep(SETUP_STEPS[at - 1])}>{t("back")}</GaButton> : null}
      {at < SETUP_STEPS.length - 1 ? <GaButton icon={<ArrowRight size={16} aria-hidden="true" />} onClick={() => showSetupStep(SETUP_STEPS[at + 1])}>{t("setupNext")}</GaButton> : null}
    </div>
  </div>;
}
