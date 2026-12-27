/**
 * Lo que el relay recuerda (un solo Durable Object): los clientes de IA registrados, los códigos de conexión que muestra la
 * aplicación, los códigos de autorización y los tokens. Los secretos y los tokens se guardan solo como hash (SHA-256).
 */
import { DurableObject } from "cloudflare:workers";

const enc = new TextEncoder();
export const sha256 = async (text: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)))].map(b => b.toString(16).padStart(2, "0")).join("");
const random = (bytes = 32) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/[+/=]/g, c => ({ "+": "-", "/": "_", "=": "" }[c]!));
const now = () => Math.floor(Date.now() / 1000);

export interface Client { client_id: string; client_name: string; redirect_uris: string[] }
interface Code { hub: string; client_id: string; redirect_uri: string; challenge: string; exp: number }
export interface Pending { client_id: string; client_name: string; redirect_uri: string; challenge: string; state: string; exp: number; status: "pending" | "approved" | "denied"; redirect_to?: string }
interface Token { hub: string; client_id: string; exp: number }

const PAIR_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const pairCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => PAIR_ALPHABET[b % PAIR_ALPHABET.length]).join("");

export class AuthStore extends DurableObject {
  /** The app registers itself the first time it connects (the secret stays on that PC); later it must show the same secret. */
  async checkApp(hub: string, secretHash: string): Promise<boolean> {
    const known = await this.ctx.storage.get<string>(`app:${hub}`);
    if (!known) { await this.ctx.storage.put(`app:${hub}`, secretHash); return true; }
    return known === secretHash;
  }
  /** The short code the app shows in Settings: the person types it in the consent page, which proves they sit at that PC. */
  async newPairCode(hub: string): Promise<string> {
    const code = pairCode();
    await this.ctx.storage.put(`pair:${code}`, { hub, exp: now() + 600 });
    return code;
  }
  async takePairCode(code: string): Promise<string | null> {
    const key = `pair:${code.trim().toUpperCase()}`;
    const found = await this.ctx.storage.get<{ hub: string; exp: number }>(key);
    if (!found) return null;
    await this.ctx.storage.delete(key);
    return found.exp > now() ? found.hub : null;
  }

  /**
   * A web AI asked to connect: it waits (5 min) for the player to say yes **in the app** (the page opens `gameaccess://connect-ai`,
   * which only the player's own PC can answer) or to type the pairing code (another device). The page asks `requestStatus`.
   */
  async newRequest(data: Omit<Pending, "exp" | "status" | "redirect_to">): Promise<string> {
    const id = random(16);
    await this.ctx.storage.put(`req:${id}`, { ...data, exp: now() + 300, status: "pending" } satisfies Pending);
    return id;
  }
  async getRequest(id: string): Promise<Pending | null> {
    const found = await this.ctx.storage.get<Pending>(`req:${id}`);
    return found && found.exp > now() ? found : null;
  }
  /** The app (with its own secret) or the typed code decides. Allowed: the AI client gets its authorization code (PKCE-bound). */
  async decideRequest(id: string, hub: string | null, allow: boolean): Promise<boolean> {
    const found = await this.getRequest(id);
    if (!found || found.status !== "pending") return false;
    const to = new URL(found.redirect_uri);
    if (allow && hub) to.searchParams.set("code", await this.newAuthCode({ hub, client_id: found.client_id, redirect_uri: found.redirect_uri, challenge: found.challenge }));
    else to.searchParams.set("error", "access_denied");
    if (found.state) to.searchParams.set("state", found.state);
    await this.ctx.storage.put(`req:${id}`, { ...found, status: allow && hub ? "approved" : "denied", redirect_to: to.toString() } satisfies Pending);
    return true;
  }
  async requestStatus(id: string): Promise<{ status: "pending" | "approved" | "denied" | "gone"; redirect_to?: string }> {
    const found = await this.getRequest(id);
    return found ? { status: found.status, redirect_to: found.status === "pending" ? undefined : found.redirect_to } : { status: "gone" };
  }

  async registerClient(raw: { client_name?: unknown; redirect_uris?: unknown }): Promise<Client | null> {
    const uris = Array.isArray(raw.redirect_uris) ? raw.redirect_uris.filter((u): u is string => typeof u === "string" && /^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(u)) : [];
    if (!uris.length || uris.length > 10) return null;
    const client: Client = { client_id: random(16), client_name: String(raw.client_name ?? "AI client").slice(0, 80), redirect_uris: uris };
    await this.ctx.storage.put(`client:${client.client_id}`, client);
    return client;
  }
  getClient(id: string) { return this.ctx.storage.get<Client>(`client:${id}`); }

  async newAuthCode(code: Omit<Code, "exp">): Promise<string> {
    const value = random();
    await this.ctx.storage.put(`code:${await sha256(value)}`, { ...code, exp: now() + 120 } satisfies Code);
    return value;
  }
  /** PKCE (S256 only): the code is worth nothing without the verifier the client kept. */
  async exchange(code: string, verifier: string, clientId: string, redirectUri: string): Promise<{ access_token: string; refresh_token: string; expires_in: number } | null> {
    const key = `code:${await sha256(code)}`;
    const found = await this.ctx.storage.get<Code>(key);
    if (!found) return null;
    await this.ctx.storage.delete(key);
    if (found.exp < now() || found.client_id !== clientId || found.redirect_uri !== redirectUri) return null;
    const expected = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(verifier))))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    if (expected !== found.challenge) return null;
    return this.issue(found.hub, found.client_id);
  }
  async refresh(refreshToken: string, clientId: string) {
    const key = `refresh:${await sha256(refreshToken)}`;
    const found = await this.ctx.storage.get<Token>(key);
    if (!found || found.client_id !== clientId || found.exp < now()) return null;
    await this.ctx.storage.delete(key);
    return this.issue(found.hub, found.client_id);
  }
  private async issue(hub: string, client_id: string) {
    const access = random(), refresh = random();
    await this.ctx.storage.put(`token:${await sha256(access)}`, { hub, client_id, exp: now() + 3600 } satisfies Token);
    await this.ctx.storage.put(`refresh:${await sha256(refresh)}`, { hub, client_id, exp: now() + 60 * 86400 } satisfies Token);
    return { access_token: access, refresh_token: refresh, expires_in: 3600 };
  }
  /** Which app an access token opens (undefined if unknown or expired). */
  async hubOf(accessToken: string): Promise<string | undefined> {
    const found = await this.ctx.storage.get<Token>(`token:${await sha256(accessToken)}`);
    return found && found.exp > now() ? found.hub : undefined;
  }
  /** «Desconectar» in the app: every AI of that app loses its access at once. */
  async revokeHub(hub: string): Promise<void> {
    for (const prefix of ["token:", "refresh:"]) for (const [key, value] of await this.ctx.storage.list<Token>({ prefix })) if (value.hub === hub) await this.ctx.storage.delete(key);
  }
}
