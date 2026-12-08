import type { Frame } from "./parts/frame";
import { framePictures } from "./parts/frame";
import { galleryUrl, isGalleryRef } from "./gallery";
import { listAssets, listDesigns, readDesign, writeDesign } from "./designStore";
import {
  DEFAULT_GRID, createCollection, findCollection, mosaicOf, readGrid, readMosaic, renameCollection, setCollectionGames, setCollectionGrid, setCollectionMosaic, type Collection, type CollectionGrid, type MosaicSettings,
} from "./collections";

/**
 * A collection's look as **one JSON document** (Seba, 2026-12-05): saved in a file, loaded from a file, and what the
 * player's AI reads and writes through MCP (mcp/designTools.ts). It is the collection without its games: the same
 * data the editor changes. Everything is read with suspicion (values outside their range are brought back), so a
 * hand-written document can't break the page. The guide with every property is `public/collection-designs/GUIDE.md`.
 */
export const DESIGN_FORMAT = "gameaccess-collection-design";
export interface CollectionDesign {
  format: typeof DESIGN_FORMAT; version: 1; name: string; layout: "mosaico";
  grid: CollectionGrid;
  mosaic: MosaicSettings;
}

export const designOf = (collection: Collection): CollectionDesign => ({
  format: DESIGN_FORMAT, version: 1, name: collection.name, layout: "mosaico",
  grid: { ...(collection.grid ?? DEFAULT_GRID) }, mosaic: mosaicOf(collection),
});

/** A design that can't be read or applied; `code` is the stable name MCP answers with. */
export class DesignError extends Error {
  constructor(message: string, readonly code: string = "design_invalid", readonly hint?: string) { super(message); }
}

/** A document read: the design as the app will use it, and what was wrong or missing. */
export function readDesignDocument(raw: unknown): { design: CollectionDesign; warnings: string[] } {
  const from = raw as Record<string, unknown> | null;
  if (!from || typeof from !== "object" || Array.isArray(from)) throw new DesignError("The design must be a JSON object.");
  if (from.format !== undefined && from.format !== DESIGN_FORMAT) throw new DesignError(`"format" must be "${DESIGN_FORMAT}".`);
  const warnings: string[] = [];
  if (from.layout !== undefined && from.layout !== "mosaico") warnings.push(`Only the "mosaico" layout can be designed in a file for now; "${String(from.layout)}" was ignored.`);
  const mosaic = readMosaic(from.mosaic);
  if (!mosaic) throw new DesignError('"mosaic" is missing: it holds "banner", "left", "right" and "grid".');
  const grid = readGrid(from.grid);
  const name = typeof from.name === "string" && from.name.trim() ? from.name.trim().slice(0, 60) : "";
  const design: CollectionDesign = { format: DESIGN_FORMAT, version: 1, name, layout: "mosaico", grid, mosaic };
  // Count what the reading dropped, so the author knows.
  for (const part of ["banner", "left", "right"] as const) {
    const sent = ((from.mosaic as Record<string, any>)?.[part]?.adorn?.layers as unknown[] | undefined)?.length ?? 0;
    const kept = mosaic[part].adorn.layers.length;
    if (sent > kept) warnings.push(`${part}: ${sent - kept} element(s) were dropped (kind must be image, text, icon or smoke).`);
  }
  const sentIntro = (from.mosaic as Record<string, any>)?.intro;
  if (Array.isArray(sentIntro) && sentIntro.length > (mosaic.intro?.length ?? 0)) warnings.push(`intro: ${sentIntro.length - (mosaic.intro?.length ?? 0)} step(s) were dropped (each needs a "target"; at most 40).`);
  const layers = new Set((["banner", "left", "right"] as const).flatMap(part => mosaic[part].adorn.layers.map(layer => `${part}:${layer.id}`)));
  for (const step of mosaic.intro ?? []) {
    if (!["banner", "left", "right", "grid", "games"].includes(step.target) && !layers.has(step.target)) warnings.push(`intro: the target "${step.target}" does not exist (use banner, left, right, grid, games or <frame>:<layer id>), so that step does nothing.`);
  }
  return { design, warnings };
}

/** The pictures a design points at that are not there: a gallery name that does not exist or an upload that was not made. */
export async function missingPictures(design: CollectionDesign): Promise<string[]> {
  const frames: Frame[] = [design.mosaic.banner, design.mosaic.left, design.mosaic.right];
  const sources = [...new Set([...frames.flatMap(framePictures), design.mosaic.grid.art].filter((src): src is string => Boolean(src)))];
  const uploaded = new Set((await listAssets().catch(() => [])).map(entry => entry.name));
  return sources.flatMap(src => {
    if (src.startsWith("data:")) return [];
    if (isGalleryRef(src)) return galleryUrl(src) ? [] : [`${src}: no such picture in the built-in gallery.`];
    if (src.startsWith("asset:")) return uploaded.has(src.slice(6)) ? [] : [`${src}: not uploaded (use collection_asset_upload).`];
    if (/^https?:\/\//i.test(src)) return [];
    return [`${src}: only "gallery:…", "asset:…" and web addresses (https://…, e.g. SteamGridDB) travel with a design; this one points at a file of one PC.`];
  });
}

export interface AppliedDesign { collection: Collection; created: boolean; warnings: string[] }

/** Puts a design on a collection (or on a new one, with `games`). The collection's name stays unless the design brings one. */
export async function applyDesign(raw: unknown, options: { collection?: string; name?: string; games?: readonly number[] } = {}): Promise<AppliedDesign> {
  const { design, warnings } = readDesignDocument(raw);
  warnings.push(...await missingPictures(design));
  let target = options.collection ? findCollection(options.collection) : undefined;
  if (options.collection && !target) throw new DesignError(`There is no collection "${options.collection}".`, "collection_not_found", "Call collection_design_list to see the ids.");
  const created = !target;
  if (!target) {
    const name = options.name?.trim() || design.name || "Collection";
    target = createCollection(name, options.games ?? [], { layout: "mosaico", mosaic: design.mosaic });
  } else {
    if (options.games) setCollectionGames(target.id, options.games);
    if (!setCollectionMosaic(target.id, design.mosaic)) throw new DesignError("The design has a picture too big to keep.", "design_too_big", "Upload the picture with collection_asset_upload and use its asset: reference.");
    if (options.name?.trim()) renameCollection(target.id, options.name.trim());
  }
  setCollectionGrid(target.id, design.grid);
  return { collection: findCollection(target.id)!, created, warnings };
}

// ---- Files: the player's saved designs and the ones that come with the app ----

const SHIPPED = "collection-designs/";
export interface DesignListing { name: string; source: "saved" | "example"; title?: string; summary?: string }

export async function listAllDesigns(): Promise<DesignListing[]> {
  const examples = await fetch(`${SHIPPED}index.json`).then(r => r.ok ? r.json() : []).catch(() => []) as Array<{ name: string; title?: string; summary?: string }>;
  const saved = await listDesigns().catch(() => []);
  return [
    ...examples.map(item => ({ ...item, source: "example" as const })),
    ...saved.map(item => ({ name: item.name.replace(/\.json$/, ""), source: "saved" as const })),
  ];
}
export async function readAnyDesign(name: string): Promise<unknown> {
  const clean = name.replace(/\.json$/, "");
  const saved = await readDesign(clean).then(JSON.parse).catch(() => undefined);
  if (saved) return saved;
  const shipped = await fetch(`${SHIPPED}${clean}.json`).then(r => r.ok ? r.json() : undefined).catch(() => undefined);
  if (!shipped) throw new DesignError(`There is no design called "${name}" (saved or example).`, "design_not_found", "Call collection_design_list to see the names.");
  return shipped;
}
export const saveDesignFile = (name: string, design: CollectionDesign) => writeDesign(name, JSON.stringify(design, null, 2));
export const designGuide = () => fetch(`${SHIPPED}GUIDE.md`).then(r => r.ok ? r.text() : "The guide is missing from this build.").catch(() => "The guide is missing from this build.");
