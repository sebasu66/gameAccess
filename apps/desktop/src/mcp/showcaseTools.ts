/** The component showcase (showcase/Showcase.tsx), for the player's AI: open it on screen or close it. */
import { setAppScreen } from "../appScreen";
import { selectNavigationSection } from "../navigation/navigationSelection";
import { setShowcaseOpen, showcaseIsOpen } from "../showcase/showcaseState";
import { str, ToolError, type McpTool } from "./tools";

export const showcaseTools: McpTool[] = [
  {
    name: "showcase_show",
    title: "Show the component showcase",
    description: "Opens (action: `open`) or closes (`close`) the showcase of the interface's components and animations, in Settings › Appearance.",
    inputSchema: { type: "object", properties: { action: { type: "string", enum: ["open", "close"] } }, required: ["action"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false },
    run: async args => {
      const action = str(args, "action");
      if (action !== "open" && action !== "close") throw new ToolError(`"action" must be "open" or "close".`, "bad_argument");
      if (action === "open") { selectNavigationSection("settings", "appearance"); setAppScreen("settings"); }
      setShowcaseOpen(action === "open");
      return { open: showcaseIsOpen() };
    },
  },
];
