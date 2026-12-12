import { toolIndex } from "./tools";

/** The registered tools as a Markdown list: name, whether it only reads, and its description. */
export const toIndexText = (developer: boolean): string =>
  "# Tools of Game Access\n\nEvery tool answers JSON (see topic `responses`). `read-only` tools change nothing.\n\n" +
  toolIndex(developer).map(tool => `- **${tool.name}** (${tool.read_only ? "read-only" : "changes things"}) — ${tool.description}`).join("\n");
