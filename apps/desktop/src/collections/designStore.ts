import { invoke } from "@tauri-apps/api/core";
import { hasTauriRuntime } from "../native";

/**
 * Where the collection designs and their uploaded pictures live (src-tauri/src/collection_designs.rs): files under
 * `%LOCALAPPDATA%\gameAccess\collections\` in the app. In the browser preview there are no files, so the same calls keep
 * them in the page's storage — enough to try the editor and the MCP tools there.
 */
export interface StoreEntry { name: string; bytes: number; modified: number }

const WEB = "gameaccess:collection-files";
type Web = { designs: Record<string, string>; assets: Record<string, string> };
const webRead = (): Web => { try { return { designs: {}, assets: {}, ...JSON.parse(localStorage.getItem(WEB) ?? "{}") }; } catch { return { designs: {}, assets: {} }; } };
const webWrite = (data: Web) => { try { localStorage.setItem(WEB, JSON.stringify(data)); } catch { throw new Error("The browser has no room left for this."); } };
const clean = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
const entries = (record: Record<string, string>, suffix: string): StoreEntry[] => Object.entries(record).map(([name, body]) => ({ name: `${name}${suffix}`, bytes: body.length, modified: 0 }));

export const listDesigns = (): Promise<StoreEntry[]> => hasTauriRuntime() ? invoke("collection_design_list") : Promise.resolve(entries(webRead().designs, ".json"));
export async function readDesign(name: string): Promise<string> {
  if (hasTauriRuntime()) return invoke("collection_design_read", { name });
  const found = webRead().designs[clean(name)];
  if (!found) throw new Error(`There is no saved design called "${name}".`);
  return found;
}
export async function writeDesign(name: string, json: string): Promise<string> {
  if (hasTauriRuntime()) return invoke("collection_design_write", { name, json });
  const key = clean(name);
  if (!key) throw new Error("The name must have 1 to 60 letters, digits, - or _.");
  const data = webRead(); data.designs[key] = json; webWrite(data);
  return key;
}
export async function deleteDesign(name: string): Promise<void> {
  if (hasTauriRuntime()) return invoke("collection_design_delete", { name });
  const data = webRead(); delete data.designs[clean(name)]; webWrite(data);
}

export const listAssets = (): Promise<StoreEntry[]> => hasTauriRuntime() ? invoke("collection_asset_list") : Promise.resolve(entries(webRead().assets, ""));
/** Saves a picture (base64, with or without its `data:` head) or a file of this PC; returns the file name to use as `asset:<file>`. */
export async function saveAsset(name: string, picture: { base64?: string; source?: string }): Promise<string> {
  if (hasTauriRuntime()) return invoke("collection_asset_save", { name, base64: picture.base64 ?? null, source: picture.source ?? null });
  if (!picture.base64) throw new Error("In the browser preview a picture must come as base64.");
  const stem = clean(name.replace(/\.[a-z]+$/i, ""));
  if (!stem) throw new Error("The name must have 1 to 60 letters, digits, - or _.");
  const head = /^data:(image\/(?:png|jpeg|webp|gif));base64,/.exec(picture.base64);
  const type = head?.[1] ?? "image/png";
  const file = `${stem}.${type === "image/jpeg" ? "jpg" : type.slice(6)}`;
  const data = webRead(); data.assets[file] = head ? picture.base64 : `data:${type};base64,${picture.base64}`; webWrite(data);
  return file;
}
export async function readAsset(file: string): Promise<string> {
  if (hasTauriRuntime()) return invoke("collection_asset_read", { file });
  const found = webRead().assets[file];
  if (!found) throw new Error(`There is no uploaded picture called "${file}".`);
  return found;
}
export async function deleteAsset(file: string): Promise<void> {
  if (hasTauriRuntime()) return invoke("collection_asset_delete", { file });
  const data = webRead(); delete data.assets[file]; webWrite(data);
}
