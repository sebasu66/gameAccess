/**
 * The window's side of the MCP door (mcp_server.rs): each request the player's AI sends arrives here as the
 * "gameaccess:mcp-request" event, runs in the interface's own code and goes back with `mcp_reply`.
 */
import { hasPlusFeatures } from "../trial";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { accountTools } from "./accountTools";
import { planTools } from "./planTools";
import { actionTools } from "./actionTools";
import { appearanceTools } from "./appearanceTools";
import { designTools } from "./designTools";
import { guideTools } from "./guideTools";
import { devTools, startDevEvents } from "./devTools";
import { magazineTools } from "./magazineTools";
import { discoverTools } from "./discoverTools";
import { setupTools } from "./setupTools";
import { showcaseTools } from "./showcaseTools";
import { gameCardTools, libraryTools } from "./libraryTools";
import { diagnoseTools } from "./diagnoseTools";
import { diskTools } from "./diskTools";
import { navigationTools } from "./navigationTools";
import { parentalTools } from "./parentalTools";
import { startMcpOnline } from "./online";
import { callTool, listTools, registerTools, ToolError } from "./tools";
import { askConnect } from "./confirm";

interface McpRequest { id: number; method: "tools/list" | "tools/call"; params?: { name?: string; arguments?: Record<string, unknown>; /** The AI's name, as its connection gave it. */ _ai?: string } }
/** The door asks whether a new AI on this PC may come in (mcp_server.rs, `admit`). */
interface ConnectRequest { id: number; method: "gameaccess/connect"; params: { name: string } }

/** Whether the developer tools are on (Settings › AI control), asked on every request so the switch acts at once. */
const developerOn = async () => { try { return (await invoke<{ developer: boolean }>("mcp_state")).developer; } catch { return false; } };

export async function answer(request: McpRequest, developer?: boolean): Promise<unknown> {
  const dev = developer ?? (isTauri() ? await developerOn() : false);
  if (request.method === "tools/list") return { tools: listTools(dev) };
  // The AI control is part of PLUS (Seba, 2026-12-05): the list stays visible so the AI can tell the player why nothing runs.
  if (isTauri() && !hasPlusFeatures()) throw new ToolError("AI control is part of Game Access PLUS. Tell the player to activate PLUS in Game Access, then try again.", "needs_plus");
  return callTool(request.params?.name ?? "", request.params?.arguments ?? {}, dev, request.params?._ai);
}

let started = false;

/** From App, once: registers the tools and starts listening. Harmless when the door is off (nothing is sent). */
export function startMcpBridge(): void {
  if (started || !isTauri()) return;
  started = true;
  registerTools([...guideTools, ...discoverTools, ...magazineTools, ...navigationTools, ...setupTools, ...showcaseTools, ...libraryTools, ...gameCardTools, ...accountTools, ...planTools, ...actionTools, ...diskTools, ...appearanceTools, ...designTools, ...diagnoseTools, ...parentalTools, ...devTools]);
  startDevEvents();
  startMcpOnline(answer);
  void listen<McpRequest | ConnectRequest>("gameaccess:mcp-request", async event => {
    const request = event.payload;
    try {
      const result = request.method === "gameaccess/connect" ? await askConnect(request.params.name) : await answer(request);
      await invoke("mcp_reply", { id: request.id, result, error: null });
    } catch (failure) {
      await invoke("mcp_reply", { id: request.id, result: null, error: failure instanceof Error ? failure.message : String(failure) }).catch(() => undefined);
    }
  }).then(() => invoke("mcp_bridge_ready")).catch(() => { started = false; });
}
