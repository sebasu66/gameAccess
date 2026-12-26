import type { CoopDetails } from "./CooptimusDetails";
import { gameMatchesLibraryFeature, normalizeSearchText, type LibraryFeatureKey } from "./librarySearch";
import type { CatalogGame, GameDetails } from "./types";

export interface EsEnAvailability {
  es: boolean;
  en: boolean;
  esAudio: boolean;
  enAudio: boolean;
  rawList: string[];
}

export interface DetailModeItem {
  key:
    | "single_player"
    | "local_multiplayer"
    | "online_multiplayer"
    | "multiplayer_lan"
    | "pvp"
    | "local_coop"
    | "online_coop"
    | "coop_lan"
    | "coop"
    | "mmo"
    | "multiplayer";
  labelKey:
    | "modeSingle"
    | "modeMultiLocal"
    | "modeMultiOnline"
    | "modeMultiLan"
    | "detailModePvp"
    | "modeCoopLocal"
    | "modeCoopOnline"
    | "modeCoopLan"
    | "modeCoop"
    | "detailModeMmo"
    | "modeMulti";
}

export interface CoopCompactSummary {
  players: Array<{ key: "local" | "online" | "lan" | "combo"; max: number }>;
  features: Array<"campaign" | "modes" | "split" | "dropInOut">;
  sourceUrl?: string;
  stale: boolean;
}

function stripHtmlTags(value: string): string {
  const stripped = value.replace(/<br\s*\/?>/gi, ", ").replace(/<[^>]+>/g, " ");
  if (typeof DOMParser === "undefined") return stripped.replace(/\s+/g, " ").trim();
  const decoded = new DOMParser().parseFromString(stripped, "text/html").documentElement.textContent ?? stripped;
  return decoded.replace(/\s+/g, " ").trim();
}

/**
 * Parses Steam's `supported_languages` string and reports Spanish / English availability.
 * Returns `null` when no language data exists (never invents values).
 */
export function parseEsEnAvailability(supportedLanguages?: string | null): EsEnAvailability | null {
  if (!supportedLanguages || !supportedLanguages.trim()) return null;
  // Steam appends a footnote like "* languages with full audio support" after a <br>.
  const withoutFootnote = supportedLanguages.split(/<br\s*\/?>/i)[0] ?? supportedLanguages;
  const entries = withoutFootnote
    .split(",")
    .map(part => stripHtmlTags(part).trim())
    .filter(Boolean);
  if (!entries.length) return null;

  let es = false;
  let en = false;
  let esAudio = false;
  let enAudio = false;
  const rawList: string[] = [];

  for (const entry of entries) {
    const hasAudio = entry.includes("*");
    const clean = entry.replace(/\*/g, "").trim();
    if (!clean) continue;
    rawList.push(clean);
    const norm = normalizeSearchText(clean);
    if (norm.startsWith("espanol") || norm.startsWith("spanish")) {
      es = true;
      if (hasAudio) esAudio = true;
    }
    if (norm.startsWith("ingles") || norm.startsWith("english")) {
      en = true;
      if (hasAudio) enAudio = true;
    }
  }

  if (!es && !en) return null;
  return { es, en, esAudio, enAudio, rawList };
}

/**
 * Extracts a displayable age rating from Steam metadata or catalog record.
 * Returns `null` when missing or zero (never invents a rating).
 */
export function parseAgeRating(requiredAge?: number | string | null): string | null {
  if (requiredAge == null) return null;
  if (typeof requiredAge === "number") {
    if (!Number.isFinite(requiredAge) || requiredAge <= 0) return null;
    return `${Math.round(requiredAge)}+`;
  }
  const trimmed = requiredAge.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10);
    return parsed > 0 ? `${parsed}+` : null;
  }
  return trimmed;
}

/**
 * Extracts confirmed play modes (single player, local/online/LAN multiplayer, PvP, co-op, MMO)
 * using Steam capability evidence without fabricating unavailable modes.
 */
export function extractDetailModes(game: CatalogGame, details: GameDetails | null): DetailModeItem[] {
  const categories = details?.steam?.categories ?? game.categories ?? [];
  const normalized = categories.map(normalizeSearchText);
  const evidence: CatalogGame = { ...game, categories };
  const has = (key: LibraryFeatureKey, expressions: string[]) =>
    gameMatchesLibraryFeature(evidence, key)
    || normalized.some(value => expressions.some(expression => value.includes(expression)));

  const items: DetailModeItem[] = [];
  const push = (cond: boolean, item: DetailModeItem) => { if (cond) items.push(item); };

  push(has("single_player", ["un jugador", "single-player", "single player"]), { key: "single_player", labelKey: "modeSingle" });
  push(has("local_coop", ["cooperativo local", "local co-op", "cooperativo de pantalla", "shared/split screen co-op"]), { key: "local_coop", labelKey: "modeCoopLocal" });
  push(has("online_coop", ["cooperativo en linea", "online co-op"]), { key: "online_coop", labelKey: "modeCoopOnline" });
  push(has("coop_lan", ["lan co-op", "cooperativo lan"]), { key: "coop_lan", labelKey: "modeCoopLan" });
  if (!items.some(item => item.key.includes("coop")) && has("coop", ["cooperativo", "co-op"])) {
    items.push({ key: "coop", labelKey: "modeCoop" });
  }

  push(has("local_multiplayer", ["jcj de pantalla", "shared/split screen pvp", "pantalla partida/compartida", "shared/split screen"]), { key: "local_multiplayer", labelKey: "modeMultiLocal" });
  push(has("online_multiplayer", ["jcj en linea", "online pvp"]), { key: "online_multiplayer", labelKey: "modeMultiOnline" });
  push(has("multiplayer_lan", ["lan pvp"]), { key: "multiplayer_lan", labelKey: "modeMultiLan" });
  push(has("pvp", ["pvp", "jcj", "jxj"]), { key: "pvp", labelKey: "detailModePvp" });
  push(has("mmo", ["multijugador masivo", "mmo", "massively multiplayer"]), { key: "mmo", labelKey: "detailModeMmo" });

  if (!items.some(item => item.key !== "single_player") && has("multiplayer", ["multijugador", "multi-player"])) {
    items.push({ key: "multiplayer", labelKey: "modeMulti" });
  }

  return items;
}

/** Builds a compact Co-Optimus summary with only available fields. */
export function summarizeCooptimus(data: CoopDetails | null): CoopCompactSummary | null {
  if (!data || data.state !== "ready") return null;
  const players: CoopCompactSummary["players"] = [];
  if (typeof data.local_players_max === "number" && data.local_players_max > 0) players.push({ key: "local", max: data.local_players_max });
  if (typeof data.online_players_max === "number" && data.online_players_max > 0) players.push({ key: "online", max: data.online_players_max });
  if (typeof data.lan_players_max === "number" && data.lan_players_max > 0) players.push({ key: "lan", max: data.lan_players_max });
  if (typeof data.combo_players_max === "number" && data.combo_players_max > 0) players.push({ key: "combo", max: data.combo_players_max });

  const features: CoopCompactSummary["features"] = [];
  if (data.coop_campaign) features.push("campaign");
  if (data.coop_modes) features.push("modes");
  if (data.shared_split_screen) features.push("split");
  if (data.drop_in_out) features.push("dropInOut");

  if (!players.length && !features.length) return null;
  return {
    players,
    features,
    sourceUrl: data.source_url?.startsWith("https://www.co-optimus.com/") ? data.source_url : undefined,
    stale: Boolean(data.stale),
  };
}

const RICH_BLOCKS = new Set(["P", "DIV", "UL", "OL", "H1", "H2", "H3", "H4", "TABLE", "BLOCKQUOTE"]);

function paragraphsFromBreaks(body: HTMLElement): void {
  const doc = body.ownerDocument;
  const blank = (node: Node | null) => node?.nodeType === Node.TEXT_NODE && !node.textContent?.trim();
  const nextTag = (node: Node | null) => { let at = node?.nextSibling ?? null; while (blank(at)) at = at?.nextSibling ?? null; return at; };
  const out: Node[] = [];
  let run: Node[] = [];
  const flush = () => {
    while (run.length && (blank(run[0]) || (run[0] as Element).tagName === "BR")) run.shift();
    while (run.length && (blank(run[run.length - 1]) || (run[run.length - 1] as Element).tagName === "BR")) run.pop();
    if (!run.length) return;
    const p = doc.createElement("p");
    for (const node of run) p.appendChild(node);
    out.push(p);
    run = [];
  };
  for (const node of Array.from(body.childNodes)) {
    const tag = node.nodeType === Node.ELEMENT_NODE ? (node as Element).tagName : "";
    if (RICH_BLOCKS.has(tag)) { flush(); out.push(node); continue; }
    if (tag === "BR" && (nextTag(node) as Element | null)?.tagName === "BR") {
      flush();
      let at: Node | null = nextTag(node);
      while (at && ((at as Element).tagName === "BR" || blank(at))) {
        const following: Node | null = at.nextSibling;
        (at as ChildNode).remove();
        at = following;
      }
      continue;
    }
    run.push(node);
  }
  flush();
  body.replaceChildren(...out);
}

/**
 * Sanitizes Steam rich HTML for the expanded description, preserving headings, lists,
 * links, images, and wide tables (wrapped for horizontal scrolling so tables stay readable).
 */
export function sanitizeDetailRichHtml(value?: string | null, paragraphs = true): string {
  if (!value) return "";
  if (typeof DOMParser === "undefined") return stripHtmlTags(value);
  const doc = new DOMParser().parseFromString(value, "text/html");
  const allowed = new Set([
    "P", "DIV", "BR", "UL", "OL", "LI", "STRONG", "B", "EM", "I",
    "H1", "H2", "H3", "H4", "A", "IMG", "BLOCKQUOTE", "HR",
    "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TH", "TD", "CAPTION", "COLGROUP", "COL",
  ]);
  for (const node of Array.from(doc.body.querySelectorAll("*"))) {
    if (!allowed.has(node.tagName)) {
      if (node.tagName === "SCRIPT" || node.tagName === "STYLE") {
        node.remove();
        continue;
      }
      const parent = node.parentNode;
      if (!parent) continue;
      while (node.firstChild) parent.insertBefore(node.firstChild, node);
      parent.removeChild(node);
      continue;
    }
    const href = node.tagName === "A" ? node.getAttribute("href") : null;
    const src = node.tagName === "IMG" ? node.getAttribute("src") : null;
    const alt = node.tagName === "IMG" ? node.getAttribute("alt") : null;
    const colspan = (node.tagName === "TH" || node.tagName === "TD") ? node.getAttribute("colspan") : null;
    const rowspan = (node.tagName === "TH" || node.tagName === "TD") ? node.getAttribute("rowspan") : null;
    for (const attr of Array.from(node.attributes)) node.removeAttribute(attr.name);
    if (/^H[1-4]$/.test(node.tagName)) node.setAttribute("class", "steam-heading");
    if (href?.startsWith("https://")) {
      node.setAttribute("href", href);
      node.setAttribute("target", "_blank");
      node.setAttribute("rel", "noreferrer");
    }
    if (src?.startsWith("https://")) {
      node.setAttribute("src", src);
      node.setAttribute("loading", "lazy");
      if (alt) node.setAttribute("alt", alt);
    }
    if (colspan && /^\d+$/.test(colspan)) node.setAttribute("colspan", colspan);
    if (rowspan && /^\d+$/.test(rowspan)) node.setAttribute("rowspan", rowspan);
  }
  if (paragraphs) paragraphsFromBreaks(doc.body);
  for (const table of Array.from(doc.body.querySelectorAll("table"))) {
    if (table.parentElement?.classList.contains("ga-stage-table-wrap")) continue;
    const wrap = doc.createElement("div");
    wrap.setAttribute("class", "ga-stage-table-wrap");
    table.parentNode?.insertBefore(wrap, table);
    wrap.appendChild(table);
  }
  return doc.body.innerHTML;
}
