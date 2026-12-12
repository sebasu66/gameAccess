/**
 * One per installed app: it holds the WebSocket the app opens OUT to the relay (so the player opens no port and touches no
 * router) and carries each MCP request from the web AI to the app and the answer back. The tools themselves run in the
 * app, through the same code as the local MCP (src/mcp), so the web AI sees exactly what a local one sees.
 */
import { DurableObject } from "cloudflare:workers";
import type { Env } from "./index";
import { isPlus, NOT_PLUS_MESSAGE, PLUS_HOLD_SECONDS } from "./plus";

const TIMEOUT_MS = 120_000;
interface Waiting { resolve: (value: unknown) => void; timer: ReturnType<typeof setTimeout> }

export class Hub extends DurableObject<Env> {
  private waiting = new Map<string, Waiting>();

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
      await this.holdPlus();
      for (const old of this.ctx.getWebSockets()) old.close(1000, "replaced by a newer connection of the same app");
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0], headers: { "sec-websocket-protocol": "ga-mcp" } });
    }
    if (url.pathname === "/online") return Response.json({ online: this.ctx.getWebSockets().length > 0 });
    if (url.pathname === "/rpc") return this.relay(await request.json());
    return new Response("Not found", { status: 404 });
  }

  private async holdPlus() { await this.ctx.storage.put("plus-until", Math.floor(Date.now() / 1000) + PLUS_HOLD_SECONDS); }
  private async plusHolds() { return ((await this.ctx.storage.get<number>("plus-until")) ?? 0) > Math.floor(Date.now() / 1000); }

  /** A JSON-RPC request from the AI: to the app and back. A notification (no id) is passed on and answered with 202. */
  private async relay(message: { id?: string | number }): Promise<Response> {
    if (!(await this.plusHolds())) return Response.json({ jsonrpc: "2.0", id: message.id ?? null, error: { code: -32002, message: NOT_PLUS_MESSAGE } });
    const app = this.ctx.getWebSockets()[0];
    if (!app) return Response.json({ jsonrpc: "2.0", id: message.id ?? null, error: { code: -32000, message: "Game Access is not open on the player's PC (or it has no internet). Ask them to open it, then try again." } });
    if (message.id === undefined) { app.send(JSON.stringify({ message })); return new Response(null, { status: 202 }); }
    const key = crypto.randomUUID();
    const answer = new Promise<unknown>(resolve => {
      const timer = setTimeout(() => { this.waiting.delete(key); resolve({ jsonrpc: "2.0", id: message.id, error: { code: -32001, message: "The app did not answer in time." } }); }, TIMEOUT_MS);
      this.waiting.set(key, { resolve, timer });
    });
    app.send(JSON.stringify({ key, message }));
    return Response.json(await answer);
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    let data: { reply_to?: string; message?: unknown; type?: string };
    try { data = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw)); } catch { return; }
    if (data.reply_to) {
      const found = this.waiting.get(data.reply_to);
      if (found) { clearTimeout(found.timer); this.waiting.delete(data.reply_to); found.resolve(data.message); }
      return;
    }
    // Every 30 minutes the app proves again that PLUS runs (the session of the player's account); without it the hold ends in an hour.
    if (data.type === "plan") {
      if (await isPlus(this.env.API_URL, { account: (data as { account?: string }).account ?? "" })) await this.holdPlus();
      else { await this.ctx.storage.delete("plus-until"); ws.send(JSON.stringify({ type: "not_plus" })); }
      return;
    }
    // The app asks for a connection code (Settings â€º AI control â€º Web) or to cut every web AI off.
    const hub = this.ctx.id.name!;
    if (data.type === "pair") ws.send(JSON.stringify({ type: "pair_code", code: await this.env.AUTH.get(this.env.AUTH.idFromName("main")).newPairCode(hub) }));
    if (data.type === "revoke") { await this.env.AUTH.get(this.env.AUTH.idFromName("main")).revokeHub(hub); ws.send(JSON.stringify({ type: "revoked" })); }
  }
  async webSocketClose(ws: WebSocket, code: number): Promise<void> { ws.close(code, "bye"); }
}

