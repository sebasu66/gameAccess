/**
 * The manual for an AI that has never seen Game Access (Seba, 2026-12-05): one tool that answers the documentation by
 * topic, so nothing has to be known beforehand. The texts are `public/mcp-guide/*.md` and `public/collection-designs/GUIDE.md`;
 * the tool index is built from the tools that are really registered, so it can't go stale.
 */
import { toIndexText } from "./guideIndex";
import { ToolError, type McpTool } from "./tools";

const TOPICS = ["overview", "app", "suggestions", "collections", "responses", "tools"] as const;
type Topic = typeof TOPICS[number];

const missing = "This part of the guide is missing from this build.";
const fetchText = (path: string) => fetch(path).then(r => r.ok ? r.text() : missing).catch(() => missing);

export async function guideText(topic: Topic, developer: boolean): Promise<string> {
  if (topic === "overview") return fetchText("mcp-guide/OVERVIEW.md");
  if (topic === "app") return fetchText("mcp-guide/APP.md");
  if (topic === "suggestions") return fetchText("mcp-guide/SUGGESTIONS.md");
  if (topic === "responses") return fetchText("mcp-guide/RESPONSES.md");
  if (topic === "collections") return fetchText("collection-designs/GUIDE.md");
  return toIndexText(developer);
}

export const guideTools: McpTool[] = [
  {
    name: "game_access_guide", title: "Documentation of Game Access (start here)",
    description: "START HERE if you do not know this app. Returns documentation as Markdown text by `topic`: `overview` (what Game Access is, vocabulary, how to behave), `app` (every part of the app, such as parental control, Steam accounts or making room, so you can teach the player), `suggestions` (personal articles on owned games with magazine_shortlist and magazine_publish, or discovery with suggest_games), `collections` (the complete manual to design collection pages with JSON), `responses` (how every tool answers: success, warnings, error codes) and `tools` (every tool with a one-line summary). Without `topic` it answers the overview and the list of topics. Read-only.",
    inputSchema: { type: "object", properties: { topic: { type: "string", enum: [...TOPICS], description: "Which part of the documentation. Default: overview." } }, additionalProperties: false },
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: async args => {
      const raw = args.topic;
      if (raw != null && (typeof raw !== "string" || !TOPICS.includes(raw as Topic))) throw new ToolError(`Unknown topic "${String(raw)}".`, "bad_argument", `Use one of: ${TOPICS.join(", ")}.`);
      const topic = (raw as Topic | undefined) ?? "overview";
      return {
        ok: true, status: "documentation", topic, topics: TOPICS, guide: await guideText(topic, false),
        next_steps: topic === "overview" ? ['game_access_guide with topic "app" before explaining how something in the app works.', 'game_access_guide with topic "suggestions" before suggesting a game.', 'game_access_guide with topic "collections" to design a collection page.', 'game_access_guide with topic "responses" to understand answers and errors.'] : [],
      };
    },
  },
];
