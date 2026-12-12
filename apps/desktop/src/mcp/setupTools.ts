/**
 * The setup section of the Game Access page (integration/IntegrationCard.tsx), for the player's AI: whether it is done and
 * showing any of its steps (to walk the player through it, or to check the flow). Linking an account and importing games
 * stay with the player (or accounts_list / link_account).
 */
import { setAppScreen } from "../appScreen";
import { getSetupMarks, getSetupStep, markSetup, resetSetup, SETUP_STEPS, setupPending, showSetupStep, type SetupStep } from "../integration/integrationState";
import { showGameAccessCard } from "../navigation/gameAccessCard";
import { str, ToolError, type McpTool } from "./tools";

const ACTIONS = [...SETUP_STEPS, "close", "stop_reminding", "reset"] as const;
type Action = typeof ACTIONS[number];

function report() {
  const marks = getSetupMarks();
  return { steam_synced: marks.steam ?? null, games_searched: marks.games ?? null, reminder_off: marks.dismissed ?? null, reminding: setupPending(marks), step: getSetupStep() };
}

export const setupTools: McpTool[] = [
  {
    name: "setup_state",
    title: "The initial setup",
    description: "Whether the setup of the Game Access page (link Steam accounts, find the games on this PC) was done, whether the page still reminds the player, and its current step.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: async () => report(),
  },
  {
    name: "setup_show",
    title: "Show a step of the initial setup",
    description: "Opens the Game Access page on its setup section. action: `steam`, `games`, `move`, `done` (shows that step), `close` (back to the cover of the page), `stop_reminding`, or `reset` (forgets what was done, so the reminder comes back).",
    inputSchema: { type: "object", properties: { action: { type: "string", enum: [...ACTIONS] } }, required: ["action"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false },
    run: async args => {
      const action = str(args, "action") as Action | undefined;
      if (!action || !ACTIONS.includes(action)) throw new ToolError(`"action" must be one of: ${ACTIONS.join(", ")}.`, "bad_argument");
      setAppScreen("home");
      if (action === "close") showGameAccessCard(null);
      else if (action === "stop_reminding") markSetup("dismissed");
      else if (action === "reset") { resetSetup(); showGameAccessCard(null); }
      else { showSetupStep(action as SetupStep); showGameAccessCard("setup"); }
      return report();
    },
  },
];
