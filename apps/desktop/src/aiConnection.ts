import { useEffect, useState } from "react";
import { setAppScreen } from "./appScreen";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { hasTauriRuntime } from "./native";
import { uiDemo } from "./devDemo/uiDemo";
import { OPENROUTER_ENABLED } from "./aiFlags";
import { openWebPage } from "./externalLinks";
export { OPENROUTER_ENABLED };

/**
 * The player's AI connection: a free OpenRouter key (ai_connection.rs). The key stays in Rust, protected by Windows;
 * the interface only learns whether there is one, its last four characters and which model it uses.
 */
export interface AiState { connected: boolean; ending: string; model: string }
/** One free model of OpenRouter's catalog; `schema` marks the ones that take a JSON schema. */
export interface AiModel { id: string; name: string; schema: boolean }
/** The model used while the player has not chosen another (DEFAULT_MODEL in ai_connection.rs). */
export const AI_DEFAULT_MODEL = "baidu/ernie-5.5-flash-preview:free";
/** Where the player makes a key. */
export const AI_KEYS_PAGE = "https://openrouter.ai/keys";
/** Why a test failed: OpenRouter refused the key, the free use ran out, there was no answer, or another status. */
export type AiTestError = "no_key" | "rejected" | "limit" | "offline" | "failed";
/** Why connecting did not end in a key: the player stopped or never finished, or OpenRouter said no. */
export type AiConnectError = "cancelled" | "rejected" | "offline" | "failed";

export const AI_KEY_EVENT = "gameaccess:ai-key";
export const AI_GUIDE_CLOSED_EVENT = "gameaccess:ai-guide-closed";
/** Asks the screen that owns the wizard to open it (Settings › AI). */
export const OPEN_AI_CONNECT_EVENT = "gameaccess:open-ai-connect";

let aiTabWanted = false;
/** Opens Settings on its AI tab (the catalog's AI search, without a key). */
export function openAiSettings() { aiTabWanted = true; setAppScreen("settings"); }
export const aiTabRequested = () => aiTabWanted;
export function clearAiTabRequest() { aiTabWanted = false; }

// Browser preview (`?uiDemo=1`): no Rust, so the state lives here and the guide window is played by a timer.
const demo = () => import.meta.env.DEV && uiDemo() && !hasTauriRuntime();
const DEMO_KEY = "gameaccess:demo-ai";
let demoState: AiState = (() => { try { return JSON.parse(sessionStorage.getItem(DEMO_KEY) || "null") ?? { connected: false, ending: "", model: AI_DEFAULT_MODEL }; } catch { return { connected: false, ending: "", model: AI_DEFAULT_MODEL }; } })();
const setDemo = (next: AiState) => { demoState = next; try { sessionStorage.setItem(DEMO_KEY, JSON.stringify(next)); } catch { /* the preview only */ } return next; };
const demoEmit = (name: string, detail: unknown, ms: number) => window.setTimeout(() => window.dispatchEvent(new CustomEvent(name, { detail })), ms);

export async function aiState(): Promise<AiState> {
  if (!OPENROUTER_ENABLED) return { connected: false, ending: "", model: AI_DEFAULT_MODEL };
  if (demo()) return demoState;
  if (!hasTauriRuntime()) return { connected: false, ending: "", model: AI_DEFAULT_MODEL };
  return invoke<AiState>("ai_state");
}

/** Keeps the pasted key; Rust tells the main window and closes the steps window. */
export async function aiSaveKey(key: string): Promise<void> {
  if (demo()) { setDemo({ ...demoState, connected: true, ending: key.trim().slice(-4) }); return; }
  await invoke("ai_save_key", { key });
}

export async function aiDisconnect(): Promise<void> {
  if (demo()) { setDemo({ connected: false, ending: "", model: demoState.model }); return; }
  await invoke("ai_disconnect");
}

/** The free models OpenRouter publishes today, the ones that take a schema first. */
export async function aiModels(): Promise<AiModel[]> {
  if (demo()) return [{ id: AI_DEFAULT_MODEL, name: "Baidu: ERNIE-5.5-Flash-Preview (free)", schema: true }, { id: "google/gemma-4-31b-it:free", name: "Google: Gemma 4 31B (free)", schema: false }];
  if (!hasTauriRuntime()) return [];
  return invoke<AiModel[]>("ai_models");
}

/** Keeps the model chosen in Settings › AI. */
export async function aiSetModel(model: AiModel): Promise<AiState> {
  if (demo()) return setDemo({ ...demoState, model: model.id });
  return invoke<AiState>("ai_set_model", { model: model.id, schema: model.schema });
}

/** Asks the free model one word with the kept key; resolves to the model's name. */
export async function aiTest(): Promise<string> {
  if (demo()) { await new Promise(resolve => window.setTimeout(resolve, 900)); return demoState.model; }
  return invoke<string>("ai_test");
}

export function aiTestError(error: unknown): AiTestError {
  const said = String(error instanceof Error ? error.message : error);
  return (["no_key", "rejected", "limit", "offline"] as const).find(kind => kind === said) ?? "failed";
}

/**
 * Connects without the player copying anything (OAuth PKCE, ai_connection.rs): their browser opens on OpenRouter,
 * they log in and authorize Game Access, and the key comes back on its own. Resolves once the key is kept.
 */
export async function aiOauthConnect(): Promise<AiState> {
  if (demo()) {
    await new Promise(resolve => window.setTimeout(resolve, 2200));
    return setDemo({ ...demoState, connected: true, ending: "a91f" });
  }
  return invoke<AiState>("ai_oauth_connect");
}

/** Stops waiting for the browser, when the player closes the dialog or goes back. */
export async function aiOauthCancel(): Promise<void> {
  if (demo()) return;
  await invoke("ai_oauth_cancel");
}

export function aiConnectError(error: unknown): AiConnectError {
  const said = String(error instanceof Error ? error.message : error);
  return (["cancelled", "rejected", "offline"] as const).find(kind => kind === said) ?? "failed";
}

/** Opens OpenRouter's key page in the player's browser and the steps window. The way out when OAuth cannot be used. */
export async function aiGuideOpen(): Promise<void> {
  if (demo()) { setDemo({ ...demoState, connected: true, ending: "a91f" }); demoEmit(AI_KEY_EVENT, { ending: "a91f" }, 2500); demoEmit(AI_GUIDE_CLOSED_EVENT, { saved: true }, 3700); return; }
  await invoke("ai_guide_open");
}

export async function aiOpenKeysInBrowser(): Promise<void> {
  if (demo()) { await openWebPage(AI_KEYS_PAGE); return; }
  await invoke("ai_open_keys_in_browser");
}

/** Listens to the steps window: the key kept, the window closed. */
export function listenAiGuide(handlers: { key: (ending: string) => void; closed: (saved: boolean) => void }): () => void {
  const onKey = (detail: unknown) => handlers.key(String((detail as { ending?: string } | null)?.ending ?? ""));
  const onClosed = (detail: unknown) => handlers.closed(Boolean((detail as { saved?: boolean } | null)?.saved));
  if (!hasTauriRuntime()) {
    const key = (event: Event) => onKey((event as CustomEvent).detail);
    const closed = (event: Event) => onClosed((event as CustomEvent).detail);
    window.addEventListener(AI_KEY_EVENT, key); window.addEventListener(AI_GUIDE_CLOSED_EVENT, closed);
    return () => { window.removeEventListener(AI_KEY_EVENT, key); window.removeEventListener(AI_GUIDE_CLOSED_EVENT, closed); };
  }
  const stops = [listen(AI_KEY_EVENT, event => onKey(event.payload)), listen(AI_GUIDE_CLOSED_EVENT, event => onClosed(event.payload))];
  return () => { for (const stop of stops) void stop.then(unlisten => unlisten()); };
}

/** A pasted key that could be one: one token without spaces. OpenRouter decides whether it works. */
export const looksLikeKey = (text: string) => /^[\x21-\x7e]{16,256}$/.test(text.trim());

/** Whether the player has an AI connected, asked once per screen that needs it (the search, Home). */
export function useAiConnected(): boolean {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () => void aiState().then(state => { if (alive) setConnected(state.connected); }).catch(() => undefined);
    check();
    window.addEventListener("focus", check);
    return () => { alive = false; window.removeEventListener("focus", check); };
  }, []);
  return connected;
}
