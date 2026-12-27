/**
 * OpenRouter (the free model the player connected with their own key: ai_connection.rs) is **switched off** (Seba, 2026-12-05):
 * it is fragile and hard to set up and maintain, and for now the only AI is the MCP (local or online, PLUS; docs/MCP_ONLINE.md).
 * Only the OpenRouter pieces hang from this: the AI tab in Settings, the AI search box in the catalog, «more like this» and
 * the commands marked «OpenRouter» in `main.rs`. Smart search and AI suggestions are NOT OpenRouter: the player's own AI fills
 * them through the MCP (mcpSuggestions.ts), so they stay in the navigation whatever this says.
 */
export const OPENROUTER_ENABLED = false;
