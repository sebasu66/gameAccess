/**
 * MCP online, the app's side (Seba, 2026-12-05; design in docs/MCP_ONLINE.md, relay in apps/mcp-relay). A web AI (Claude on the
 * web, ChatGPT) reaches the player's Game Access through a relay on Cloudflare: this window opens ONE WebSocket out to it (no
 * port, no router), the relay passes each MCP message in, the same tools as the local door answer it and the answer goes back.
 *
 * - PLUS (paid or the free trial) only, and the player's account must be signed in: the relay asks the account server itself (the app sends the
 *   session of the account as proof, every connection and every 30 minutes).
 * - A web AI connects when the player says yes here: the relay's consent page opens `gameaccess://connect-ai?request=…`, the
 *   player sees who asks and answers; or, from another device, types the 8-letter code that `requestPairCode` shows.
 * - Never the developer tools, whatever the local switch says.
 */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useSyncExternalStore } from "react";
import { ACCOUNT_CHANGED_EVENT, getAccount, getAccountToken } from "../account";
import { ACTIVATION_CHANGED_EVENT } from "../activation";
import { translate } from "../i18n";
import { confirmNotice } from "../notice/notice";
import { narrate } from "../narrationLog";
import { hasPlusFeatures } from "../trial";

/** Until the domain `mcp.gameaccess.site` is on Cloudflare, the relay lives at its workers.dev address. */
export const RELAY_URL = "https://gameaccess-mcp-relay.gameaccess.workers.dev";
const ENABLED_KEY = "gameaccess:mcpOnline";
const PROOF_EVERY_MS = 30 * 60_000;

export type OnlineStatus = "off" | "needs_account" | "needs_plus" | "connecting" | "online" | "error";
export interface OnlineState { enabled: boolean; status: OnlineStatus; /** The code to type on another device, and when it stops working. */ code: { text: string; until: number } | null; message: string }
type Handler = (request: { id: number; method: "tools/list" | "tools/call"; params?: { name?: string; arguments?: Record<string, unknown>; _ai?: string } }, developer: boolean) => Promise<unknown>;

const flag = () => { try { return localStorage.getItem(ENABLED_KEY) === "1"; } catch { return false; } };
let state: OnlineState = { enabled: flag(), status: "off", code: null, message: "" };
const listeners = new Set<() => void>();
const set = (change: Partial<OnlineState>) => { state = { ...state, ...change }; for (const listener of listeners) listener(); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getOnlineState = () => state;
export const useMcpOnline = (): OnlineState => useSyncExternalStore(subscribe, getOnlineState, getOnlineState);

let handler: Handler | null = null;
let socket: WebSocket | null = null;
let retry: ReturnType<typeof setTimeout> | undefined;
let proof: ReturnType<typeof setInterval> | undefined;
let attempts = 0;

const b64url = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const identity = () => invoke<{ install: string; secret: string }>("mcp_online_identity");
const wsUrl = () => `${RELAY_URL.replace(/^http/, "ws")}/app/connect`;

/** What this PC lacks for the online door, or null when it may connect. */
function missing(): "needs_account" | "needs_plus" | null {
  if (!getAccount() || !getAccountToken()) return "needs_account";
  if (!hasPlusFeatures()) return "needs_plus";
  return null;
}

function close(status: OnlineStatus, message = "") {
  clearTimeout(retry); clearInterval(proof); retry = undefined; proof = undefined;
  const old = socket; socket = null;
  if (old) { old.onclose = null; old.onmessage = null; old.onerror = null; try { old.close(1000, "bye"); } catch { /* closed already */ } }
  set({ status, message, ...(status === "off" ? { code: null } : {}) });
}

function schedule() {
  clearTimeout(retry);
  if (!state.enabled) return;
  attempts += 1;
  retry = setTimeout(() => void connect(), Math.min(60_000, 1500 * 2 ** Math.min(attempts, 5)));
}

/** Opens (or reopens) the connection when it is turned on and the player can use it. */
export async function connect(): Promise<void> {
  if (!isTauri() || !handler || !state.enabled) return;
  if (socket && socket.readyState <= 1) return;
  const lack = missing();
  if (lack) { close(lack); return; }
  set({ status: "connecting", message: "" });
  try {
    const { install, secret } = await identity();
    const token = `auth.${b64url(JSON.stringify({ install, secret, account: getAccountToken() ?? "" }))}`;
    const ws = new WebSocket(wsUrl(), ["ga-mcp", token]);
    socket = ws;
    ws.onopen = () => { attempts = 0; set({ status: "online", message: "" }); proof = setInterval(sendProof, PROOF_EVERY_MS); };
    ws.onmessage = event => void received(ws, String(event.data));
    ws.onerror = () => undefined;
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null; clearInterval(proof);
      // A refusal (402: no PLUS, 401: unknown secret) never gets as far as "open"; it looks like an early close.
      set({ status: state.enabled ? "connecting" : "off" });
      schedule();
    };
  } catch (failure) {
    set({ status: "error", message: failure instanceof Error ? failure.message : String(failure) });
    schedule();
  }
}

function sendProof() { socket?.readyState === 1 && socket.send(JSON.stringify({ type: "plan", account: getAccountToken() ?? "" })); }

const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
/** The name of the last web AI that said hello: the relay does not repeat it on each call. */
let webAi: string | undefined;

/** One JSON-RPC message from the relay → the answer (same shapes as mcp_server.rs gives the local door). */
async function respond(message: { id?: number | string; method?: string; params?: Record<string, unknown> }): Promise<unknown | null> {
  const { id, method = "", params = {} } = message;
  if (id === undefined) return null; // a notification
  if (method === "initialize") {
    const info = params.clientInfo as { title?: unknown; name?: unknown } | undefined;
    const named = info?.title ?? info?.name;
    webAi = typeof named === "string" && named.trim() ? named.trim().slice(0, 60) : undefined;
    const asked = String(params.protocolVersion ?? "");
    return { jsonrpc: "2.0", id, result: {
      protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0], capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "game-access", title: "Game Access", version: "online" },
      instructions: "Game Access is a Windows desktop app: the player's game library and catalog on their PC. You are connected through the internet to the running app. START by calling the tool `game_access_guide` (no arguments): it explains the app, every tool and how they answer. Read before you write, never guess ids, talk to the player in their language. To suggest a game (the AI suggestions page), first call `game_access_guide` with topic `suggestions` and follow its steps: it is a research process, not a quick answer. Games you suggest or show must be available today: released or in early access, never upcoming ones. Before deleting or uninstalling anything say what and why.",
    } };
  }
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method !== "tools/list" && method !== "tools/call") return rpcError(id, -32601, "Method not found");
  try {
    const result = await handler!({ id: 0, method, params: { ...(params as { name?: string; arguments?: Record<string, unknown> }), _ai: webAi } }, false);
    return { jsonrpc: "2.0", id, result };
  } catch (failure) {
    const text = failure instanceof Error ? failure.message : String(failure);
    return method === "tools/call" ? { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: true } } : rpcError(id, -32603, text);
  }
}

async function received(ws: WebSocket, raw: string) {
  let data: { key?: string; message?: { id?: number | string; method?: string }; type?: string; code?: string };
  try { data = JSON.parse(raw); } catch { return; }
  if (data.type === "pair_code" && data.code) { set({ code: { text: data.code, until: Date.now() + 10 * 60_000 } }); return; }
  if (data.type === "not_plus") { close("needs_plus"); return; }
  if (data.type === "revoked") return;
  if (!data.message) return;
  const answer = await respond(data.message);
  if (data.key && answer && ws.readyState === 1) ws.send(JSON.stringify({ reply_to: data.key, message: answer }));
}

// ---- What the player does in Settings › AI control › Web ----

export function setOnlineEnabled(enabled: boolean) {
  try { localStorage.setItem(ENABLED_KEY, enabled ? "1" : "0"); } catch { /* the choice lasts until the app closes */ }
  set({ enabled });
  attempts = 0;
  if (enabled) void connect(); else close("off");
}

/** The 8-letter code for another device (the relay makes it; it lasts 10 minutes). */
export function requestPairCode(): boolean {
  if (socket?.readyState !== 1) return false;
  socket.send(JSON.stringify({ type: "pair" }));
  return true;
}

/** Cuts every web AI off at once (their tokens stop working); the connection itself stays. */
export function disconnectWebAis(): boolean {
  if (socket?.readyState !== 1) return false;
  socket.send(JSON.stringify({ type: "revoke" }));
  return true;
}

/** A new name and secret for this PC: every web AI set up before is gone for good. */
export async function forgetThisPc(): Promise<void> {
  disconnectWebAis();
  await new Promise(resolve => setTimeout(resolve, 600));
  await invoke("mcp_online_renew");
  close(state.enabled ? "connecting" : "off");
  if (state.enabled) void connect();
}

// ---- «Claude wants to connect» (the link the relay's page opened) ----

interface Link { request: string; relay: string }
const handled = new Set<string>();

async function approve(link: Link) {
  if (handled.has(link.request)) return;
  handled.add(link.request);
  // Only the relay this app uses: a link cannot send the app's secret anywhere else.
  if (link.relay.replace(/\/+$/, "") !== RELAY_URL) { void narrate(`MCP online: link for another relay ignored (${new URL(link.relay).host}).`, { area: "MCP", level: "WARN" }); return; }
  const lack = missing();
  if (lack) { await confirmNotice({ title: translate(lack === "needs_account" ? "mcpOnlineNeedAccount" : "mcpOnlineNeedPlus"), confirmLabel: translate("close"), cancelLabel: translate("notNow"), kind: "primary" }); return; }
  const headers = async () => { const { install, secret } = await identity(); return { "X-Install": install, Authorization: `Bearer ${secret}`, "X-Account-Session": getAccountToken() ?? "" }; };
  const url = `${RELAY_URL}/app/request/${encodeURIComponent(link.request)}`;
  try {
    const seen = await fetch(url, { headers: await headers(), cache: "no-store" });
    if (!seen.ok) { await confirmNotice({ title: translate("mcpOnlineExpired"), confirmLabel: translate("close"), cancelLabel: translate("notNow"), kind: "primary" }); return; }
    const who = await seen.json() as { client_name: string; redirect_host: string };
    const yes = await confirmNotice({ title: translate("mcpOnlineAsk", { name: who.client_name }), text: translate("mcpOnlineAskText", { host: who.redirect_host }), confirmLabel: translate("mcpOnlineAllow"), cancelLabel: translate("mcpOnlineDeny"), kind: "primary" });
    await fetch(url, { method: "POST", headers: { ...(await headers()), "Content-Type": "application/json" }, body: JSON.stringify({ allow: yes }) });
    void narrate(`MCP online: ${who.client_name} ${yes ? "allowed" : "refused"} by the player.`, { area: "MCP" });
  } catch (failure) {
    void narrate(`MCP online: the request could not be answered: ${failure instanceof Error ? failure.message : String(failure)}.`, { area: "MCP", level: "WARN" });
  }
}

/** From the bridge, once: gives the online door the same tools as the local one, and starts listening. */
export function startMcpOnline(handle: Handler): void {
  if (handler || !isTauri()) return;
  handler = handle;
  const retryNow = () => { if (state.enabled) { attempts = 0; if (!missing() || state.status === "needs_account" || state.status === "needs_plus") void connect(); } };
  window.addEventListener(ACCOUNT_CHANGED_EVENT, retryNow);
  window.addEventListener(ACTIVATION_CHANGED_EVENT, retryNow);
  void listen<Link>("gameaccess:connect-ai", event => void approve(event.payload));
  void invoke<Link | null>("mcp_online_take_link").then(link => { if (link) void approve(link); }).catch(() => undefined);
  void connect();
}

