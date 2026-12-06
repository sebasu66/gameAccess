import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { useOpeningSettled } from "../centralDialog/openingSettled";
import { useMcpWork, type McpPhase, type McpWork } from "./activity";
import { buddyArt, getBuddy, useBuddy } from "./buddy";
import { startBuddyVoice } from "./buddyVoice";
import "./mcp-working.css";

/** The robot's pose for each thing the AI can be doing (public/ga/robot, drawn by Seba; the player chooses which of the three drawings in Settings › AI control). */
const POSE: Record<McpPhase, string> = { running: "running", waiting: "waiting", ok: "success", error: "error", idle: "idle" };
/** How long the robot takes to go back behind the edge (the CSS transition of .ga-ai-buddy-art). */
const LEAVE_MS = 600;

/**
 * The little robot that shows what the player's AI is doing (Seba, 2026-12-06): it comes out from behind the right edge of the
 * window, near the bottom where the player is looking, and beside it says which command is running; it changes pose when the
 * command waits for the player to allow it, ends well or fails, and, a moment after the last one ends, falls asleep for a while and goes back behind the edge.
 * Nothing in it is a control.
 */
export default function McpWorking() {
  const { t } = useI18n();
  const work = useMcpWork();
  const buddy = useBuddy();
  const opened = useOpeningSettled();
  useEffect(() => { startBuddyVoice(() => getBuddy() !== "off"); }, []);
  // The last thing told is kept while the robot leaves, so it does not change its face on the way out.
  const [shown, setShown] = useState<McpWork | null>(null);
  const [out, setOut] = useState(false);
  useEffect(() => {
    if (work) { setShown(work); setOut(false); return; }
    setOut(true);
    const gone = window.setTimeout(() => setShown(null), LEAVE_MS);
    return () => window.clearTimeout(gone);
  }, [work]);
  if (!shown || !opened || buddy === "off") return null;
  return <div className="ga-ai-buddy" data-phase={shown.phase} data-out={out || undefined} role="status" aria-live="polite" aria-label={t("mcpWorkingTitle")}>
    <div className="ga-ai-buddy-plate">
      <span className="ga-ai-buddy-who">{t("mcpWorkingTitle")}{shown.running > 1 ? ` · ${shown.running}` : ""}</span>
      <b className="ga-ai-buddy-status">{t(`mcpPhase_${shown.phase}`)}</b>
      {shown.phase === "idle" ? null : <code className="ga-ai-buddy-command" title={shown.title}>{shown.name}</code>}
    </div>
    <img className="ga-ai-buddy-art" data-buddy={buddy} src={buddyArt(buddy, POSE[shown.phase])} alt="" draggable={false} />
  </div>;
}
