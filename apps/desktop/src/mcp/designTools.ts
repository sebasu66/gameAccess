/**
 * Collection pages through MCP (Seba, 2026-12-05): the player's AI designs a collection's page by writing one JSON
 * document, uploads the pictures it needs, and looks at the result. The same functions the editor's «Guardar/Cargar
 * diseño» use (collections/design.ts), so the AI and the screen never disagree. The guide with every property is
 * `public/collection-designs/GUIDE.md`, served by `collection_design_guide`.
 */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { GALLERY } from "../collections/gallery";
import { collectionSectionId, findCollection, getCollections, setCollectionCover } from "../collections/collections";
import { DesignError, applyDesign, designGuide, designOf, listAllDesigns, readAnyDesign, saveDesignFile, readDesignDocument, missingPictures } from "../collections/design";
import { listAssets, saveAsset } from "../collections/designStore";
import { libraryScanState, scanLibrary } from "../libraryScan";
import { selectNavigationSection } from "../navigation/navigationSelection";
import { logAction } from "./confirm";
import { ToolContent, ToolError, num, str, type McpTool } from "./tools";

const DESIGN_HINT = 'Read game_access_guide with topic "collections", or try collection_design_check.';
const asDesignError = (failure: unknown): never => { throw failure instanceof DesignError ? new ToolError(failure.message, failure.code, failure.hint ?? DESIGN_HINT) : failure; };
/** A success: `ok`, what happened (`status`), the data, and what is sensible next. */
const done = (status: string, data: Record<string, unknown>, next_steps: string[] = []) => ({ ok: true, status, ...data, next_steps });
const notFound = (id: string) => new ToolError(`There is no collection "${id}".`, "collection_not_found", "Call collection_design_list to see the ids.");
/** The Rust side answers plain text; the codes are its sentences. */
function assetError(failure: unknown): ToolError {
  const message = failure instanceof Error ? failure.message : String(failure);
  const code = /too big/i.test(message) ? "asset_too_big" : /Only PNG|not a picture|not valid base64/i.test(message) ? "asset_unsupported" : "asset_failed";
  const hint = code === "asset_too_big" ? "Send a picture under 6 MB." : code === "asset_unsupported" ? "Send a PNG, JPEG, WebP or GIF as base64." : "Check the name and the path.";
  return new ToolError(message, code, hint);
}
const summary = (id: string) => { const found = findCollection(id); return found ? { id: found.id, name: found.name, layout: found.layout, games: found.games.length, has_design: Boolean(found.mosaic), covers: found.covers ?? {} } : null; };
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Shows a collection's page, the way the navigation menu does. */
async function open(id: string) {
  if (!findCollection(id)) throw notFound(id);
  selectNavigationSection("play", collectionSectionId(id));
  await wait(1400);
}

export const designTools: McpTool[] = [
  {
    name: "collection_design_guide", title: "How to design a collection page",
    description: "The complete manual to design a collection page as a JSON document: workflow, every property of frames and elements (text, image, icon, smoke) with ranges and defaults, how pictures are referenced, design advice. Returns `{ok, status, guide}` where `guide` is Markdown. Same text as game_access_guide with topic \"collections\". Read-only.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true },
    run: async () => done("documentation", { guide: await designGuide() }, ["collection_design_list to see what there is to work with."]),
  },
  {
    name: "collection_design_list", title: "Designs, collections and pictures",
    description: "Lists what there is to work with. Returns `{ok, status, collections, designs, gallery, uploaded}`: `collections` = the player's collection pages (`id` is what other tools take as `collection`); `designs` = examples shipped with the app and designs saved earlier (`name` is what collection_design_get takes); `gallery` = pictures built into the app (use their `ref` in a design); `uploaded` = pictures sent with collection_asset_upload. Read-only; no arguments.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true },
    run: async () => done("listed", {
      collections: getCollections().filter(item => !item.draft).map(item => summary(item.id)),
      designs: await listAllDesigns(),
      gallery: GALLERY.filter(picture => picture.kind !== "juegos").map(picture => ({ ref: picture.ref, kind: picture.kind })),
      uploaded: (await listAssets()).map(entry => ({ ref: `asset:${entry.name}`, bytes: entry.bytes })),
    }, ["collection_design_get to read a design as a starting point.", "collection_design_set to create or restyle a collection."]),
  },
  {
    name: "collection_design_get", title: "Read a design",
    description: "Reads a design as JSON. Give exactly one of: `name` (an example or saved design, from collection_design_list `designs`) or `collection` (the id of a collection: its current design). Returns `{ok, status:\"found\", design}`. Errors: bad_argument (neither given), design_not_found, collection_not_found. Read-only.",
    inputSchema: { type: "object", properties: { name: { type: "string", description: "Name of an example or saved design, e.g. \"carreras\"." }, collection: { type: "string", description: "A collection id (collection_design_list)." } }, additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async args => {
      const id = str(args, "collection"), name = str(args, "name");
      if (id) { const found = findCollection(id); if (!found) throw notFound(id); return done("found", { design: designOf(found) }, ["Edit it and send it back with collection_design_set."]); }
      if (!name) throw new ToolError('Give "name" (an example or a saved design) or "collection".', "bad_argument", "Call collection_design_list to see the names and ids.");
      return done("found", { design: await readAnyDesign(name).catch(asDesignError) }, ["Edit it and send it with collection_design_set."]);
    },
  },
  {
    name: "collection_design_set", title: "Apply a design to a collection",
    description: "Applies a design (the JSON document of the guide) to a collection, replacing its look, and shows that page to the player. With `collection` it restyles that collection; without it, it CREATES a new collection called `name` holding `games` (app ids; by default up to 8 installed games so the grid is not empty). `save_as` also stores the design as a file. Returns `{ok, status:\"created\"|\"updated\", collection:{id,name,games,…}, saved_as, warnings, next_steps}`. `warnings` are not errors: the design WAS applied, but e.g. a picture does not exist or an element was dropped; read and fix them. Errors: bad_argument, design_invalid, design_too_big, collection_not_found. Use collection_design_check first if unsure. Changes the player's collections (never deletes).",
    inputSchema: { type: "object", properties: {
      design: { type: "object", description: 'The design document: {"format":"gameaccess-collection-design","version":1,"layout":"mosaico","grid":{…},"mosaic":{"banner":…,"left":…,"right":…,"grid":…}}. Full format: game_access_guide topic "collections".' },
      collection: { type: "string", description: "Id of the collection to change. Omit to create one." },
      name: { type: "string", description: "Name of a new collection, or a new name for the existing one." },
      games: { type: "array", items: { type: "number" }, description: "App ids to show in the collection." },
      save_as: { type: "string", description: "Also save the design as a file with this name." },
    }, required: ["design"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: async args => {
      if (!args.design || typeof args.design !== "object" || Array.isArray(args.design)) throw new ToolError('"design" must be a JSON object.', "bad_argument", DESIGN_HINT);
      let games = Array.isArray(args.games) ? (args.games as unknown[]).filter((n): n is number => typeof n === "number") : undefined;
      const id = str(args, "collection");
      if (!id && !games) {
        await scanLibrary().catch(() => undefined);
        games = libraryScanState().games.filter(game => game.installed && game.app_id != null).slice(0, 8).map(game => game.app_id as number);
      }
      const applied = await applyDesign(args.design, { collection: id, name: str(args, "name"), games }).catch(asDesignError);
      const saveAs = str(args, "save_as");
      const saved = saveAs ? await saveDesignFile(saveAs, designOf(applied.collection)).catch(failure => { throw new ToolError(failure instanceof Error ? failure.message : String(failure), "design_save_failed", "Use a name of letters, digits, - and _."); }) : undefined;
      logAction(`${applied.created ? "nueva colección" : "diseño de"} «${applied.collection.name}»`);
      await open(applied.collection.id);
      return done(applied.created ? "created" : "updated", { collection: summary(applied.collection.id), saved_as: saved ?? null, warnings: applied.warnings },
        [applied.warnings.length ? "Fix the warnings and apply again." : "collection_preview to look at the page.", "Keep iterating: change the JSON and call collection_design_set with `collection` set to this id."]);
    },
  },
  {
    name: "collection_asset_upload", title: "Upload a picture for designs",
    description: "Saves a picture in the app's collection pictures folder. Send the picture as `base64` (with or without a data: prefix) OR as `source` (path of a file on the player's PC). PNG, JPEG, WebP or GIF, max 6 MB; uploading the same `name` again replaces it. Returns `{ok, status:\"uploaded\", ref:\"asset:<file>\", file}`: put `ref` in a design wherever a picture is expected (`art`). Cut-outs with transparent background (PNG/WebP) work best. Errors: bad_argument, asset_too_big, asset_unsupported, asset_failed.",
    inputSchema: { type: "object", properties: {
      name: { type: "string", description: "A short name: letters, digits, - and _ (becomes the file name; the extension is decided by the picture)." },
      base64: { type: "string", description: "The picture's bytes in base64. Use this or `source`." }, source: { type: "string", description: "Path of a file on this PC." },
    }, required: ["name"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: async args => {
      const name = str(args, "name"), base64 = str(args, "base64"), source = str(args, "source");
      if (!name) throw new ToolError('"name" is required.', "bad_argument", "Give a short name such as \"red-car\".");
      if (!base64 && !source) throw new ToolError("Send the picture as base64 or give the path of a file.", "bad_argument", "Pass `base64` or `source`.");
      const file = await saveAsset(name, { base64, source }).catch(failure => { throw assetError(failure); });
      logAction(`imagen de colecciones «${file}»`);
      return done("uploaded", { ref: `asset:${file}`, file }, ["Use `ref` as `art` of a layer or background in a design, then collection_design_set."]);
    },
  },
  {
    name: "collection_design_check", title: "Validate a design without applying it",
    description: "Dry run: reads a design exactly as collection_design_set would, WITHOUT changing anything. Returns `{ok, status:\"valid\", design, warnings}` where `design` is the normalized document (values clamped to their ranges) and `warnings` list problems (missing pictures, dropped elements). Errors: design_invalid. Read-only.",
    inputSchema: { type: "object", properties: { design: { type: "object", description: "The design document to check." } }, required: ["design"], additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async args => { try { const { design, warnings } = readDesignDocument(args.design); const all = [...warnings, ...await missingPictures(design)]; return done("valid", { design, warnings: all }, [all.length ? "Fix the warnings." : "collection_design_set to apply it."]); } catch (failure) { return asDesignError(failure); } },
  },
  {
    name: "collection_cover_set", title: "Set a game's cover inside one collection",
    description: "Gives a game a different cover ONLY inside one collection's page: the game's general card and every other collection keep theirs. `cover` is a picture reference from collection_design_list (`gallery:…`, `asset:<file>` after collection_asset_upload), a web address (https://…) or a file path on this PC; omit or leave empty to remove it (the game goes back to its usual cover). Returns `{ok, status:\"set\"|\"removed\", collection, app_id, cover, covers}` where `covers` is every override of that collection. Errors: bad_argument, collection_not_found. Covers are 600x900 (2:3).",
    inputSchema: { type: "object", properties: {
      collection: { type: "string", description: "A collection id (collection_design_list)." },
      app_id: { type: "number", description: "The game's Steam app id; it should be one of the collection's games." },
      cover: { type: "string", description: "Picture reference, web address or file path. Empty removes the override." },
    }, required: ["collection", "app_id"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: async args => {
      const id = str(args, "collection"), appId = num(args, "app_id", { min: 1 }), cover = str(args, "cover");
      if (!id || appId == null) throw new ToolError('"collection" and "app_id" are required.', "bad_argument", "Call collection_design_list for the ids.");
      if (!findCollection(id)) throw notFound(id);
      setCollectionCover(id, appId, cover);
      logAction(`portada de ${appId} en «${findCollection(id)?.name}»`);
      const warnings = cover && cover.startsWith("asset:") && !(await listAssets()).some(entry => `asset:${entry.name}` === cover) ? [`${cover} has not been uploaded: collection_asset_upload first.`] : [];
      return done(cover ? "set" : "removed", { collection: id, app_id: appId, cover: cover ?? null, covers: findCollection(id)?.covers ?? {}, warnings }, ["collection_preview to look at the page."]);
    },
  },
  {
    name: "collection_preview", title: "Look at a collection page",
    description: "Shows a collection's page to the player and returns a PNG screenshot of the Game Access window, so you can judge the design. Needs the desktop app. Errors: bad_argument, collection_not_found, preview_unavailable. Iterate: change the JSON, collection_design_set, preview again.",
    inputSchema: { type: "object", properties: { collection: { type: "string", description: "A collection id." } }, required: ["collection"], additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async args => {
      const id = str(args, "collection");
      if (!id) throw new ToolError('"collection" is required.', "bad_argument", "Call collection_design_list for the ids.");
      await open(id);
      if (!isTauri()) throw new ToolError("Pictures of the window need the desktop app.", "preview_unavailable", "Use the installed Game Access app.");
      void invoke("mcp_show_window").catch(() => undefined);
      await wait(400);
      const data = await invoke<string>("mcp_screenshot").catch(failure => { throw new ToolError(`The window could not be captured: ${String(failure)}`, "preview_unavailable", "Make sure Game Access is open and not minimized, then retry."); });
      return new ToolContent([{ type: "image", data, mimeType: "image/png" }]);
    },
  },
];
