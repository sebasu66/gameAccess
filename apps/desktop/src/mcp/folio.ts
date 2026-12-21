import { ToolError } from "./tools";

export type Signal = { key: string; kind: "liked" | "disliked" | "steam" | "starts"; name: string; value?: number };
export type Photo = { src: string; caption?: string; x?: number; y?: number };
export type Spread = {
  layout: "free" | "modular";
  title: string; accent?: string; body: string; quote?: string;
  asideTitle: string; aside: string; images: Photo[];
};
export type Folio = { pages: Spread[]; evidence: Signal[]; cover?: string };

const short = (maxLength: number) => ({ type: "string", minLength: 1, maxLength });
const photo = { type: "object", additionalProperties: false, required: ["src"], properties: {
  src: { ...short(900000), description: "HTTPS Steam CDN or SteamGridDB artwork, or a base64 PNG, JPEG or WebP data URL for original art." },
  caption: short(90), x: { type: "number", minimum: 0, maximum: 100 }, y: { type: "number", minimum: 0, maximum: 100 },
} };
export const pagesSchema = { type: "array", minItems: 1, maxItems: 10, items: {
  type: "object", additionalProperties: false, required: ["layout", "title", "body", "asideTitle", "aside"],
  properties: {
    layout: { type: "string", enum: ["free", "modular"] }, title: short(90), accent: short(45), body: short(3800),
    quote: short(170), asideTitle: short(65), aside: short(1400),
    images: { type: "array", maxItems: 4, items: photo, description: "Free: main illustration and optional inset. Modular: four photos in order. x/y are focal point percentages." },
  },
} };

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ToolError("Expected a JSON object");
  return value as Record<string, unknown>;
}
export function copy(item: Record<string, unknown>, field: string, max: number, optional = false): string {
  const raw = item[field];
  if (optional && raw == null) return "";
  if (typeof raw !== "string" || !raw.trim() || raw.trim().length > max) throw new ToolError(field + " must be 1–" + max + " characters.");
  return raw.trim();
}

export function parseFolio(args: Record<string, unknown>, signals: Signal[]): Folio {
  const { pages, evidence } = args;
  if (!Array.isArray(pages) || !pages.length || pages.length > 10) throw new ToolError("Send 1–10 pages.");
  if (!Array.isArray(evidence) || !evidence.length || evidence.length > 3) throw new ToolError("Choose 1–3 evidence keys from player_taste.");
  const verified = [...new Set(evidence)].map(key => {
    const signal = signals.find(s => s.key === key);
    if (!signal) throw new ToolError("Unknown or outdated evidence. Read player_taste again.");
    return signal;
  });
  let budget = 1000000;
  function picture(src: string) {
    if (src.length <= 2048 && /^https:\/\/(?:[a-z0-9-]+\.)+(?:steamstatic\.com|steamgriddb\.com)\/[^\s\\]+$/i.test(src)) return src;
    if (src.length <= 900000 && /^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(src) && (budget -= src.length) >= 0) return src;
    throw new ToolError("Use Steam or SteamGridDB HTTPS images, or original raster data URLs up to 1 MB combined.");
  }
  return {
    evidence: verified,
    cover: args.cover == null ? undefined : picture(copy(args, "cover", 900000)),
    pages: pages.map(value => {
      const p = record(value);
      const layout = p.layout;
      if (layout !== "free" && layout !== "modular") throw new ToolError("Choose free or modular.");
      const images = p.images ?? [];
      if (!Array.isArray(images) || images.length > (layout === "free" ? 2 : 4)) throw new ToolError("Max 2 images for free, 4 for modular.");
      return { layout, title: copy(p, "title", 90), accent: copy(p, "accent", 45, true), body: copy(p, "body", 3800),
        quote: copy(p, "quote", 170, true), asideTitle: copy(p, "asideTitle", 65), aside: copy(p, "aside", 1400),
        images: images.map(raw => {
          const im = record(raw);
          const focus = (n: unknown) => {
            if (n == null) return 50;
            if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 100) throw new ToolError("Expected a focal point from 0 to 100.");
            return n;
          };
          return { src: picture(copy(im, "src", 900000)), caption: copy(im, "caption", 90, true), x: focus(im.x), y: focus(im.y) };
        }),
      };
    }),
  };
}
