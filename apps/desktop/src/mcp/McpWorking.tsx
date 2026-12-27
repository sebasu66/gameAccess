import { Check, LoaderCircle, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import GaBalloon from "../components/ga/Balloon";
import GaBotClose from "../components/ga/BotClose";
import { useI18n, type TranslationKey } from "../i18n";
import { useOpeningSettled } from "../centralDialog/openingSettled";
import { useMcpWork, type McpPhase, type McpWork } from "./activity";
import { buddyArt, getBuddy, useBuddy } from "./buddy";
import { startBuddyVoice } from "./buddyVoice";
import "./mcp-working.css";

/** The robot's pose for each thing the AI can be doing (public/ga/robot, drawn by Seba; the player chooses which of the three drawings in Settings › AI control). */
const POSE: Record<McpPhase, string> = { running: "running", waiting: "waiting", ok: "success", error: "error", working: "running", idle: "idle" };
/** The sign beside each call of the list. */
const MARK = { running: LoaderCircle, ok: Check, error: X } as const;
/** How long the robot takes to go back behind the edge (the CSS transition of .ga-ai-buddy-face). */
const LEAVE_MS = 600;

/**
 * The little robot that shows what the player's AI is doing (Seba, 2026-12-06): it comes out from behind the right edge of the
 * window, near the bottom where the player is looking, and thinks, in a thought balloon, which commands run: each with its sign
 * (running, done or failed), the newest at the bottom and the older ones fading away (2026-12-07). It changes
 * pose when the command waits for the player to allow it, ends well or fails. Between the calls of a job it keeps working
 * (2026-12-07); without more of them it rests in the corner, smaller and quiet, and goes back behind the edge. Its close mark
 * sends it away until the AI's next job: the first call after it rested or left.
 */
export default function McpWorking() {
  const { t } = useI18n();
  const work = useMcpWork();
  const buddy = useBuddy();
  const opened = useOpeningSettled();
  const [closed, setClosed] = useState(false);
  useEffect(() => { startBuddyVoice(() => getBuddy() !== "off"); }, []);
  // The last thing told is kept while the robot leaves, so it does not change its face on the way out.
  const [shown, setShown] = useState<McpWork | null>(null);
  const [out, setOut] = useState(false);
  const before = useRef<McpPhase>();
  useEffect(() => {
    if (before.current === "idle" && work && work.phase !== "idle") setClosed(false);
    before.current = work?.phase;
    if (work) { setShown(work); setOut(false); return; }
    setClosed(false);
    setOut(true);
    const gone = window.setTimeout(() => setShown(null), LEAVE_MS);
    return () => window.clearTimeout(gone);
  }, [work]);
  /** What a call does, in the player's language; the tool's own title if it has no phrase yet. */
  const doing = (call: McpWork["calls"][number]) => {
    const key = `mcpDo_${call.name}`;
    const text = t(key as TranslationKey);
    return text === key ? call.title : text;
  };
  if (!shown || !opened || closed || buddy === "off") return null;
  return <div className="ga-ai-buddy is-ai" data-phase={shown.phase} data-out={out || undefined} aria-label={t("mcpWorkingTitle")}>
    {shown.phase === "idle" ? null : <GaBalloon kind="thought" tail="right" className="ga-ai-buddy-balloon" role="status" aria-live="polite">
      <b className="ga-balloon-title ga-ai-buddy-status">{shown.ai ? `${shown.ai} · ` : ""}{t(`mcpPhase_${shown.phase}`)}{shown.running > 1 ? ` · ${shown.running}` : ""}</b>
      <ul className="ga-ai-buddy-calls">{shown.calls.map((call) => {
        const Mark = MARK[call.status];
        return <li key={call.id} data-status={call.status}>
          <span className="ga-balloon-text ga-ai-buddy-command" title={call.name}>{doing(call)}</span>
          <Mark size={16} strokeWidth={3} role="img" aria-label={t(`mcpPhase_${call.status}`)} />
        </li>;
      })}</ul>
    </GaBalloon>}
    <span className="ga-ai-buddy-face">
      <img className="ga-ai-buddy-art" data-buddy={buddy} src={buddyArt(buddy, POSE[shown.phase])} alt="" draggable={false} />
      <GaBotClose label={t("setupCompanionClose")} onClick={() => setClosed(true)} />
    </span>
  </div>;
}
