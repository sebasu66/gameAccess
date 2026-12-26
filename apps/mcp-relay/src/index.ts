/**
 * Game Access MCP online (relay). A web AI (Claude on the web, ChatGPTâ€¦) connects to `https://<PUBLIC_URL>/mcp` with OAuth 2.1
 * (authorization code + PKCE, dynamic client registration); the player's own app, which keeps a WebSocket open to this
 * relay, runs the tools. Nothing of the library or the PC is stored here: the relay only carries messages.
 * Design and limits: docs/MCP_ONLINE.md.
 */
import { AuthStore, sha256 } from "./auth";
import { Hub } from "./hub";
import { consentPage, leavePage } from "./consent";
import { isPlus } from "./plus";

export { AuthStore, Hub };
export interface Env { HUB: DurableObjectNamespace<Hub>; AUTH: DurableObjectNamespace<AuthStore>; PUBLIC_URL: string; API_URL: string }

const json = (body: unknown, status = 200, headers: HeadersInit = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const store = (env: Env) => env.AUTH.get(env.AUTH.idFromName("main"));
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id, x-install, x-account-session", "access-control-allow-methods": "GET, POST, DELETE, OPTIONS" };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const base = env.PUBLIC_URL;

    // ---- Discovery (RFC 9728 and RFC 8414) ----
    if (url.pathname.startsWith("/.well-known/oauth-protected-resource")) return json({ resource: `${base}/mcp`, authorization_servers: [base], bearer_methods_supported: ["header"] }, 200, cors);
    if (url.pathname.startsWith("/.well-known/oauth-authorization-server")) return json({
      issuer: base, authorization_endpoint: `${base}/authorize`, token_endpoint: `${base}/token`, registration_endpoint: `${base}/register`,
      response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"],
    }, 200, cors);

    // ---- OAuth ----
    if (url.pathname === "/register" && request.method === "POST") {
      const client = await store(env).registerClient(await request.json().catch(() => ({})) as { client_name?: unknown; redirect_uris?: unknown });
      return client ? json({ ...client, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }, 201, cors) : json({ error: "invalid_redirect_uri" }, 400, cors);
    }
    if (url.pathname === "/authorize" && request.method === "GET") return authorize(env, url);
    if (url.pathname === "/authorize/code" && request.method === "POST") return authorizeWithCode(request, env);
    if (url.pathname === "/authorize/status") return json(await store(env).requestStatus(url.searchParams.get("request") ?? ""));
    if (url.pathname.startsWith("/app/request/")) { const answer = await appRequest(request, env, url); const headers = new Headers(answer.headers); for (const [k, v] of Object.entries(cors)) headers.set(k, v); return new Response(answer.body, { status: answer.status, headers }); }
    if (url.pathname === "/token" && request.method === "POST") {
      const form = await request.formData();
      const grant = String(form.get("grant_type") ?? ""), clientId = String(form.get("client_id") ?? "");
      const tokens = grant === "authorization_code"
        ? await store(env).exchange(String(form.get("code") ?? ""), String(form.get("code_verifier") ?? ""), clientId, String(form.get("redirect_uri") ?? ""))
        : grant === "refresh_token" ? await store(env).refresh(String(form.get("refresh_token") ?? ""), clientId) : null;
      return tokens ? json({ token_type: "Bearer", ...tokens }, 200, cors) : json({ error: "invalid_grant" }, 400, cors);
    }

    // ---- The MCP door for the web AI ----
    if (url.pathname === "/mcp") {
      const token = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
      const hub = token ? await store(env).hubOf(token) : undefined;
      if (!hub) return new Response("Unauthorized", { status: 401, headers: { ...cors, "www-authenticate": `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"` } });
      if (request.method === "GET" || request.method === "DELETE") return new Response(null, { status: 405, headers: cors }); // no SSE stream, no sessions
      if (request.method !== "POST") return new Response(null, { status: 405, headers: cors });
      const body = await request.json().catch(() => null);
      if (!body || Array.isArray(body)) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Send one JSON-RPC message per request." } }, 400, cors);
      const answer = await env.HUB.get(env.HUB.idFromName(hub)).fetch("https://hub/rpc", { method: "POST", body: JSON.stringify(body) });
      return new Response(answer.body, { status: answer.status, headers: { "content-type": "application/json", ...cors } });
    }

    // ---- The player's app connects here (outbound WebSocket) ----
    if (url.pathname === "/app/connect") {
      // A browser WebSocket cannot set headers, so the app sends its proof as a subprotocol: `auth.<base64url of {install, secret, account}>`.
      const proof = parseProof(request.headers.get("sec-websocket-protocol") ?? "");
      if (!proof || !/^[A-Za-z0-9_-]{16,64}$/.test(proof.install) || !proof.secret) return new Response("Unauthorized", { status: 401 });
      if (!(await store(env).checkApp(proof.install, await sha256(proof.secret)))) return new Response("Unauthorized", { status: 401 });
      // PLUS only, asked of the account server with the session of the player's account.
      if (!(await isPlus(env.API_URL, { account: proof.account }))) return new Response("PLUS account required", { status: 402 });
      return env.HUB.get(env.HUB.idFromName(proof.install)).fetch(new Request("https://hub/ws", { method: request.method, headers: request.headers }));
    }
    if (url.pathname === "/") return new Response("Game Access MCP relay", { headers: { "content-type": "text/plain" } });
    return new Response("Not found", { status: 404 });
  },
};

function parseProof(header: string): { install: string; secret: string; account: string } | null {
  const token = header.split(",").map(part => part.trim()).find(part => part.startsWith("auth."));
  if (!token) return null;
  try {
    const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.slice(5).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)))) as Record<string, unknown>;
    return { install: String(raw.install ?? ""), secret: String(raw.secret ?? ""), account: String(raw.account ?? "") };
  } catch { return null; }
}

const HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'" };

/** An AI asks to connect: a pending request is made and the page lets the player say yes in the app (or type the code). */
async function authorize(env: Env, url: URL): Promise<Response> {
  const q = url.searchParams;
  const client = await store(env).getClient(q.get("client_id") ?? "");
  const redirect = q.get("redirect_uri") ?? "";
  if (!client || !client.redirect_uris.includes(redirect)) return new Response("Unknown client or redirect address.", { status: 400 });
  if (q.get("response_type") !== "code" || q.get("code_challenge_method") !== "S256" || !q.get("code_challenge")) return new Response("Only the authorization code with PKCE (S256) is accepted.", { status: 400 });
  const id = await store(env).newRequest({ client_id: client.client_id, client_name: client.client_name, redirect_uri: redirect, challenge: q.get("code_challenge")!, state: (q.get("state") ?? "").slice(0, 500) });
  return new Response(consentPage(client.client_name, id, env.PUBLIC_URL), { headers: HTML });
}

/** Another device: the typed code (shown in the app) stands for the player's yes. */
async function authorizeWithCode(request: Request, env: Env): Promise<Response> {
  const form = await request.formData();
  const id = String(form.get("request") ?? "");
  const pending = await store(env).getRequest(id);
  if (!pending) return new Response("This request expired. Start the connection again from your AI.", { status: 400 });
  const deny = form.get("decision") === "deny";
  const hub = deny ? null : await store(env).takePairCode(String(form.get("code") ?? ""));
  if (!deny && !hub) return new Response(consentPage(pending.client_name, id, env.PUBLIC_URL, "That code is not valid or has expired. Open Settings › AI control › Web in Game Access and ask for a new one."), { status: 403, headers: HTML });
  await store(env).decideRequest(id, hub, !deny);
  const done = await store(env).requestStatus(id);
  return done.redirect_to ? new Response(leavePage(done.redirect_to), { headers: HTML }) : new Response("Done.", { status: 200 });
}

/** The player's app (it knows its own secret and proves PLUS) looks at a request and answers it. */
async function appRequest(request: Request, env: Env, url: URL): Promise<Response> {
  const install = request.headers.get("x-install"), secret = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!install || !/^[A-Za-z0-9_-]{16,64}$/.test(install) || !secret || !(await store(env).checkApp(install, await sha256(secret)))) return new Response("Unauthorized", { status: 401 });
  const id = decodeURIComponent(url.pathname.split("/")[3] ?? "");
  if (request.method === "GET") {
    const pending = await store(env).getRequest(id);
    if (!pending || pending.status !== "pending") return json({ error: "gone" }, 404);
    return json({ client_name: pending.client_name, redirect_host: new URL(pending.redirect_uri).host });
  }
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!(await isPlus(env.API_URL, { account: request.headers.get("x-account-session") ?? "" }))) return new Response("PLUS account required", { status: 402 });
  const body = await request.json().catch(() => null) as { allow?: unknown } | null;
  const ok = await store(env).decideRequest(id, install, body?.allow === true);
  return ok ? json({ ok: true }) : json({ error: "gone" }, 404);
}


