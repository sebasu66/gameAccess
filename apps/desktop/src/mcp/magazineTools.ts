import { setAppScreen } from "../appScreen";
import { queryCatalogCache } from "../catalogCache";
import { libraryScanState, scanLibrary } from "../libraryScan";
import { blockedDescriptorIds } from "../parentalControl";
import { mostPlayed } from "../steamPlaytime";
import { loadTasteNames, type Ratings } from "../tasteProfile";
import { selectNavigationSection } from "../navigation/navigationSelection";
import { addMcpSuggestions, gameKey, getMcpSuggestions, savedSuggestionIds, showMcpSuggestions } from "../mcpSuggestions";
import { copy, pagesSchema, parseFolio, record, type Signal } from "./folio";
import { ToolError, type McpTool } from "./tools";

export function gameSignals(ratings: Ratings, names = loadTasteNames()): Signal[] {
  const games = libraryScanState().games;
  const result: Signal[] = [];
  for (const [id, vote] of Object.entries(ratings)) {
    const name = names?.[Number(id)];
    if (typeof name !== "string" || !name || (vote !== 1 && vote !== -1)) continue;
    const kind = vote === 1 ? "liked" : "disliked";
    result.push({ key: kind + ":" + id, kind, name });
  }
  // Steam measures time. Local launches must never be presented as measured hours.
  for (const { app_id, hours } of mostPlayed(40)) {
    const name = games.find(g => g.app_id === app_id)?.name;
    if (name) result.push({ key: "steam:" + app_id, kind: "steam", name, value: Math.round(hours * 10) / 10 });
  }
  for (const g of games) {
    if (g.app_id && g.plays && g.plays > 0) result.push({ key: "starts:" + g.app_id, kind: "starts", name: g.name, value: g.plays });
  }
  return result;
}

function idOf(row: Record<string, unknown>) {
  const id = row.app_id;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) throw new ToolError("Expected a Steam app_id.");
  return id;
}
async function eligible(ids: number[]) {
  if (!libraryScanState().summary) await scanLibrary();
  const state = libraryScanState();
  if (state.error || !state.summary) throw new ToolError("Refresh the library before choosing a game.");
  const owned = new Set(state.games.map(g => g.app_id));
  const candidates = ids.filter(id => owned.has(id));
  if (!candidates.length) return [];
  const blocked = blockedDescriptorIds();
  const { items } = await queryCatalogCache({ app_ids: candidates, limit: candidates.length, exclude_content_descriptor_ids: blocked.length ? blocked : undefined });
  const votes = readRatings();
  return items.filter(game => game.app_id && candidates.includes(game.app_id) && votes[game.id] !== -1);
}

export function readRatings(): Ratings {
  try { return JSON.parse(localStorage.getItem("gameaccess:preferences") || "{}") ?? {}; } catch { return {}; }
}

const app_id = { type: "integer", minimum: 1 };
export const magazineTools: McpTool[] = [
  {
    name: "magazine_shortlist", title: "Choose from your library",
    description: "For a personal feature on a game the player owns. Read player_taste and library_list(filter: all) first. Send 1–5 owned games, best first, with a concrete reason grounded in play history or votes. Replaces Smart Search results. Wait for the player to choose on screen before researching the feature.",
    inputSchema: { type: "object", required: ["games"], additionalProperties: false, properties: {
      games: { type: "array", minItems: 1, maxItems: 5, items: { type: "object", required: ["app_id","why"], additionalProperties: false, properties: { app_id, why: { type: "string", maxLength: 200 } } } },
    } },
    annotations: { readOnlyHint: false },
    run: async args => {
      if (!Array.isArray(args.games) || !args.games.length || args.games.length > 5) throw new ToolError("Send 1–5 library games.");
      const rows = args.games.map(record);
      const ids = rows.map(idOf);
      if (new Set(ids).size !== ids.length) throw new ToolError("Do not repeat a game.");
      const games = await eligible(ids);
      const picks = rows.flatMap(row => {
        const game = games.find(g => g.app_id === idOf(row));
        return game ? [{ game, why: copy(row, "why", 200) }] : [];
      });
      if (!picks.length) throw new ToolError("No eligible games in this library selection.");
      showMcpSuggestions("search", { picks, reply: "", magazine: true });
      selectNavigationSection("explore", "smartSearch");
      setAppScreen("home");
      return { shown: picks.map(p => gameKey(p.game)), left_out: ids.filter(id => !games.some(g => g.app_id === id)), waiting_for_player: true };
    },
  },
  {
    name: "magazine_selection", title: "Read the player's choice",
    description: "After the player chooses in Smart Search, read their choice. If null, wait. Check game_details and player_taste before writing.",
    annotations: { readOnlyHint: true }, inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const search = getMcpSuggestions("search");
      return { app_id: search?.magazine ? search.chosen ?? null : null, has_shortlist: !!search?.magazine };
    },
  },
  {
    name: "magazine_publish", title: "Publish a personal library feature",
    description: "Only for the game chosen in magazine_shortlist. Use 1–3 keys from player_taste.evidence. Address the player directly. Explain WHY a specific moment may fit their recorded preferences and what may put them off. Treat hours and launches as play, not approval. Never infer hobbies, invent quotes or present guesses as facts. Write in their language. Send 1–10 spreads, ideally 90–150 words each. Optional accent completes the title. Quote is an excerpt from your own text. Use replace only for an explicitly requested rewrite. Saved in AI Suggestions.",
    inputSchema: { type: "object", additionalProperties: false, required: ["app_id","evidence","pages"], properties: {
      app_id, evidence: { type: "array", minItems: 1, maxItems: 3, items: { type: "string" } }, cover: { type: "string" }, pages: pagesSchema, replace: { type: "boolean" },
    } },
    annotations: { readOnlyHint: false, destructiveHint: true },
    run: async args => {
      const id = idOf(args);
      const choice = getMcpSuggestions("search");
      if (!choice?.magazine || choice.chosen !== id) throw new ToolError("Wait for this game's selection in Smart Search.");
      const [game] = await eligible([id]);
      if (!game || getMcpSuggestions("search") !== choice) throw new ToolError("Selection changed or no longer eligible.");
      if (savedSuggestionIds().includes(id) && args.replace !== true) throw new ToolError("Already published. Only set replace on an explicit update.");
      const folio = parseFolio(args, gameSignals(readRatings()));
      await addMcpSuggestions([{ game, why: folio.pages[0].body.slice(0, 500), report: { folio } }], "", choice);
      selectNavigationSection("explore", "aiSuggestions");
      setAppScreen("home");
      return { app_id: id, pages: folio.pages.length, screen: "Explore › AI suggestions" };
    },
  },
];
