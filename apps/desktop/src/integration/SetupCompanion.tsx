/**
 * The companion that follows the player until the library is set up (docs/GUI_DESIGN.md §4.63, Seba 2026-12-07): the same
 * character that shows what the player's AI does, floating over whatever screen is open with a short speech plate that says
 * what to do from there. It changes nothing in the screen behind. In the setup section it comments on each step; elsewhere,
 * while the setup is pending, it offers to take the player to it. It steps aside while the AI is working.
 */
import { useState } from "react";
import { useRestricted } from "../accessRole";
import { setAppScreen, useAppScreen } from "../appScreen";
import { useBigPicture } from "../bigPicture";
import { useOpeningSettled } from "../centralDialog/openingSettled";
import { GaButton, GaClose } from "../components/ga/Buttons";
import { useI18n, type TranslationKey } from "../i18n";
import { useMcpWork } from "../mcp/activity";
import { buddyArt, useBuddy } from "../mcp/buddy";
import "../mcp/mcp-working.css";
import { showGameAccessCard, useGameAccessCard } from "../navigation/gameAccessCard";
import { useNavigationSelection } from "../navigation/navigationSelection";
import { markSetup, setupPending, useSetupMarks, useSetupStep, type SetupStep } from "./integrationState";
import "./integration.css";

const SAYS: Record<SetupStep, TranslationKey> = { steam: "setupSaySteam", games: "setupSayGames", move: "setupSayMove", done: "setupSayDone" };

export default function SetupCompanion() {
  const { t } = useI18n();
  const screen = useAppScreen();
  const selection = useNavigationSelection();
  const card = useGameAccessCard();
  const marks = useSetupMarks();
  const step = useSetupStep();
  const buddy = useBuddy();
  const aiWorking = useMcpWork();
  const opened = useOpeningSettled();
  const restricted = useRestricted();
  const bigPicture = useBigPicture();
  /** Closed until the app is opened again; "stop reminding me" is for good. */
  const [closed, setClosed] = useState(false);

  /** The Game Access page is on screen (not the Explore sections that share the home screen). */
  const hub = screen === "home" && selection.homeMode !== "explore";
  const inSetup = hub && card === "setup";
  const pending = setupPending(marks);
  if (closed || aiWorking || !opened || restricted || bigPicture || !(inSetup || pending)) return null;

  const cover = hub && card === null;
  const say: TranslationKey = inSetup ? SAYS[step] : cover ? "setupHintCover" : hub ? "setupHintSection" : "setupHintAway";
  const go = () => { showGameAccessCard("setup"); setAppScreen("home"); };
  // On the cover it stands beside the first section, which is on the left.
  return <aside className="ga-ai-buddy ga-companion" data-phase="idle" data-side={cover ? "left" : "right"} aria-label={t("setupCompanionName")}>
    <div className="ga-ai-buddy-plate ga-companion-plate">
      <header className="ga-companion-head">
        <span className="ga-ai-buddy-who">{inSetup ? t("setupCompanionName") : t("hubStartHere")}</span>
        <GaClose small label={t("setupCompanionClose")} onClick={() => setClosed(true)} />
      </header>
      <p className="ga-companion-say" role="status" aria-live="polite">{t(say)}</p>
      {inSetup && !pending ? null : <div className="ga-actions ga-actions-end">
        {pending ? <GaButton onClick={() => markSetup("dismissed")}>{t("setupNoReminder")}</GaButton> : null}
        {inSetup ? null : <GaButton variant="primary" onClick={go}>{t("setupOpen")}</GaButton>}
      </div>}
    </div>
    {buddy === "off" ? null : <img className="ga-ai-buddy-art" data-buddy={buddy} src={buddyArt(buddy, inSetup && step === "done" ? "success" : "idle")} alt="" draggable={false} />}
  </aside>;
}
