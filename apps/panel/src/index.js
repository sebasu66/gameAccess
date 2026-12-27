// The owner's panel: a small app of its own, outside Render, so it can tell when Render is down.
// It receives the website's events (/hook/web) and Patreon's member notices (/hook/patreon), looks at the server every
// minute (cron), keeps everything in D1 and wakes the phone with Web Push.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import * as agents from './agents.js';
import { all, getState, now, run, setState, within } from './db.js';
import * as history from './history.js';
import { clientChallenge, signatureOk } from './passkey.js';
import { sendPush } from './push.js';

const YEAR = 365 * 24 * 3600;
const LOGIN_TRIES = 10; // per address, every 15 minutes
const HITS_PER_HOUR = 120;
const WEB_EVENTS = ['view', 'download', 'patreon'];
const BOTS = /bot|crawl|spider|preview|headless|lighthouse|facebookexternalhit/i;
const REPEAT_AFTER = 6 * 3600; // the same problem is told again only after this long
const TABLES = [
  'CREATE TABLE IF NOT EXISTS hits (day TEXT, event TEXT, page TEXT, referrer TEXT, visitor TEXT, at INTEGER)',
  ...history.TABLES,
  ...agents.TABLES,
  'CREATE INDEX IF NOT EXISTS hits_day ON hits (day)',
  'CREATE TABLE IF NOT EXISTS patreon (day TEXT, at INTEGER, trigger TEXT, member TEXT, UNIQUE (day, trigger, member))',
  'CREATE TABLE IF NOT EXISTS alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, title TEXT, body TEXT)',
  'CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY)',
  'CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, public_key TEXT)',
  'CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT, until INTEGER)',
];

const day = (back = 0) => new Date(Date.now() - 3 * 3600e3 - back * 86400e3).toISOString().slice(0, 10); // Argentina
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const hmac = (secret, text, algorithm = 'sha256') => createHmac(algorithm, secret).update(text).digest('hex');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const address = (request) => request.headers.get('CF-Connecting-IP') || '';

let ready;
const prepare = (db) => (ready ||= db.batch(TABLES.map((sql) => db.prepare(sql))).catch((error) => { ready = null; throw error; }));

// ---------------------------------------------------------------- alerts

export async function alert(env, title, body) {
  await run(env.DB, 'INSERT INTO alerts (at, title, body) VALUES (?, ?, ?)', now(), title, body);
  for (const { endpoint } of await all(env.DB, 'SELECT endpoint FROM subs')) {
    try {
      const status = await sendPush(endpoint, env.VAPID_PUBLIC, env.VAPID_PRIVATE);
      if (status === 404 || status === 410) await run(env.DB, 'DELETE FROM subs WHERE endpoint = ?', endpoint);
      else if (status >= 300) console.warn('push refused', status);
    } catch (error) {
      console.warn('push failed', String(error));
    }
  }
}

async function alertOnce(env, key, title, body) {
  if (await getState(env.DB, `told:${key}`)) return;
  await setState(env.DB, `told:${key}`, true, REPEAT_AFTER);
  await alert(env, title, body);
}

// ---------------------------------------------------------------- the server watcher

export async function watch(env) {
  const before = (await getState(env.DB, 'server')) || { fails: 0, down: false, data: null };
  const started = Date.now();
  let data = null;
  let reachable = false;
  try {
    const health = await fetch(`${env.SERVER_URL}/health`, { signal: AbortSignal.timeout(45000) });
    reachable = health.ok;
    if (reachable) {
      const reply = await fetch(`${env.SERVER_URL}/panel/data`, { headers: { 'X-Panel-Token': env.PANEL_TOKEN || '' }, signal: AbortSignal.timeout(30000) });
      if (reply.ok) data = await reply.json();
    }
  } catch (error) {
    console.warn('server check failed', String(error));
  }
  const fails = reachable ? 0 : before.fails + 1;
  // Two misses in a row, so one slow answer is not an alarm.
  const down = fails >= 2 || (before.down && !reachable);
  if (down && !before.down) await alert(env, 'Servidor caído', 'El servidor de Game Access no responde.');
  if (before.down && reachable) await alert(env, 'Servidor de vuelta', 'El servidor volvió a responder.');
  await setState(env.DB, 'server', { fails, down, reachable, at: now(), ms: reachable ? Date.now() - started : null, data: data || before.data, fresh: Boolean(data) });
  await history.sample(env.DB, data);
  if (data) await checkLimits(env, data);
  if (data?.unread_messages != null) {
    const seen = await getState(env.DB, 'unread');
    if (seen != null && data.unread_messages > seen) await alert(env, 'Mensaje de un jugador', 'Hay un mensaje nuevo desde la app.');
    await setState(env.DB, 'unread', data.unread_messages);
  }
}

async function checkLimits(env, data) {
  const r = data.resources;
  if (r?.budget_bytes) {
    const share = r.bytes_out / r.budget_bytes;
    if (share >= 0.8) await alertOnce(env, share >= 0.95 ? 'traffic-95' : 'traffic-80', 'Tráfico alto', `Va ${Math.round(share * 100)} % del tráfico del mes.`);
  }
  if (r?.cpu_limit_percent && r.cpu_percent >= r.cpu_limit_percent) {
    await alertOnce(env, 'cpu', 'Servidor exigido', `CPU al ${Math.round(r.cpu_percent)} %.`);
  }
  for (const problem of data.problems || []) {
    if (problem.level === 'bad') await alertOnce(env, problem.key || problem.text, 'Problema en Game Access', problem.text);
  }
}

// ---------------------------------------------------------------- incoming

async function webHit(request, env) {
  const agent = request.headers.get('User-Agent') || '';
  const text = await request.text();
  const done = new Response(null, { status: 204 });
  if (!agent || BOTS.test(agent) || text.length > 1000) return done;
  let event, page, referrer = '';
  try {
    const body = JSON.parse(text);
    event = body.e;
    page = String(body.p || '').slice(0, 80);
    if (body.r) referrer = new URL(body.r).hostname.slice(0, 80);
  } catch {
    return done;
  }
  if (!WEB_EVENTS.includes(event)) return done;
  // No cookies and no address kept: the visitor is a hash that changes every day.
  const visitor = hmac(env.PANEL_PASSWORD, `${day()}|${address(request)}|${agent}`).slice(0, 16);
  if (!(await within(env.DB, `hit:${visitor}`, HITS_PER_HOUR, 3600))) return done;
  await run(env.DB, 'INSERT INTO hits (day, event, page, referrer, visitor, at) VALUES (?, ?, ?, ?, ?, ?)', day(), event, page, referrer, visitor, now());
  return done;
}

async function patreonHook(request, env, ctx) {
  const body = await request.text();
  const signature = (request.headers.get('X-Patreon-Signature') || '').toLowerCase();
  if (!env.PATREON_SECRET || !same(hmac(env.PATREON_SECRET, body, 'md5'), signature)) return json({ error: 'bad_signature' }, 403);
  const trigger = request.headers.get('X-Patreon-Event') || '';
  let member = '';
  let attributes = {};
  try {
    const { data } = JSON.parse(body);
    member = String(data.id);
    attributes = data.attributes || {};
  } catch {
    return json({ error: 'bad_payload' }, 422);
  }
  if (trigger.startsWith('members:')) {
    await history.member(env.DB, member, trigger, attributes);
    const added = await run(env.DB, 'INSERT OR IGNORE INTO patreon (day, at, trigger, member) VALUES (?, ?, ?, ?)', day(), now(), trigger, member);
    const title = { 'members:create': 'Patreon: miembro nuevo', 'members:pledge:create': 'Patreon: suscripción paga nueva' }[trigger];
    if (title && added.meta.changes) ctx.waitUntil(alert(env, title, 'Mirá el panel.'));
  }
  if (!env.PATREON_FORWARD_URL) return json({ ok: true });
  const reply = await fetch(env.PATREON_FORWARD_URL, {
    method: 'POST', body,
    headers: { 'Content-Type': 'application/json', 'X-Patreon-Event': trigger, 'X-Patreon-Signature': signature },
  });
  return json({ ok: reply.ok }, reply.ok ? 200 : 502); // Patreon tries again when the server did not take it
}

/** A message of Game Access's mailbox, sent by the script in scripts/correo.gs. */
async function mailHook(request, env, ctx) {
  const token = request.headers.get('X-Mail-Token') || '';
  if (!env.MAIL_TOKEN || !same(token, env.MAIL_TOKEN)) return json({ error: 'bad_token' }, 401);
  const mail = await request.json().catch(() => null);
  if (!mail?.id) return json({ error: 'bad_payload' }, 422);
  const from = String(mail.from || '').slice(0, 80);
  const subject = String(mail.subject || '(sin asunto)').slice(0, 140);
  const added = await run(env.DB, 'INSERT OR IGNORE INTO mails (id, at, sender, subject) VALUES (?, ?, ?, ?)', String(mail.id).slice(0, 80), now(), from, subject);
  if (!added.meta.changes) return json({ ok: true });
  // Patreon has no webhook for comments: its own notice mail is how they are known.
  const patreon = /patreon\.com/i.test(from);
  const title = patreon ? (/coment|comment|repl|respond/i.test(subject) ? 'Patreon: comentario' : 'Patreon: aviso') : `Correo de ${from.replace(/\s*<.*>/, '') || 'alguien'}`;
  ctx.waitUntil(alert(env, title, subject));
  return json({ ok: true });
}

// ---------------------------------------------------------------- the panel

const session = (env, until) => `${until}.${hmac(env.PANEL_PASSWORD, `panel:${until}`)}`;

function signedIn(request, env) {
  const token = /(?:^|;\s*)panel=([^;]+)/.exec(request.headers.get('Cookie') || '')?.[1] || '';
  const until = Number(token.split('.')[0]);
  return Boolean(env.PANEL_PASSWORD) && until > now() && same(token, session(env, until));
}

async function login(request, env) {
  if (!env.PANEL_PASSWORD) return json({ error: 'Falta configurar la contraseña.' }, 503);
  if (!(await within(env.DB, `login:${address(request)}`, LOGIN_TRIES, 900))) return json({ error: 'Demasiados intentos. Probá en un rato.' }, 429);
  const { password } = await request.json().catch(() => ({}));
  if (typeof password !== 'string' || !same(hmac('login', password), hmac('login', env.PANEL_PASSWORD))) return json({ error: 'Contraseña incorrecta.' }, 401);
  return welcome(env);
}

const welcome = (env) => json({ ok: true }, 200, { 'Set-Cookie': `panel=${session(env, now() + YEAR)}; Max-Age=${YEAR}; Path=/; HttpOnly; Secure; SameSite=Lax` });

/** A value the device has to sign: valid for five minutes and once. */
async function challenge(env) {
  const value = randomBytes(32).toString('base64url');
  await setState(env.DB, `challenge:${value}`, true, 300);
  return value;
}

/** Whether this is an unused challenge of ours; using it spends it. */
const spend = async (env, value) =>
  Boolean(value) && (await run(env.DB, 'DELETE FROM state WHERE key = ? AND until > ?', `challenge:${value}`, now())).meta.changes === 1;

async function passkeyLogin(request, env) {
  if (!env.PANEL_PASSWORD) return json({ error: 'Falta configurar la contraseña.' }, 503);
  const body = await request.json().catch(() => ({}));
  const url = new URL(request.url);
  if (!(await spend(env, clientChallenge(body.clientDataJSON, 'webauthn.get', url.origin)))) return json({ error: 'El pedido venció: probá de nuevo.' }, 401);
  const row = await env.DB.prepare('SELECT public_key FROM passkeys WHERE id = ?').bind(String(body.id || '')).first();
  if (!row || !signatureOk({ ...body, publicKey: row.public_key }, url.hostname)) return json({ error: 'Este dispositivo no está registrado.' }, 401);
  return welcome(env);
}

/** Only someone already inside can add a device. */
async function passkeyRegister(request, env) {
  const body = await request.json().catch(() => ({}));
  const { origin } = new URL(request.url);
  if (!(await spend(env, clientChallenge(body.clientDataJSON, 'webauthn.create', origin)))) return json({ error: 'El pedido venció: probá de nuevo.' }, 401);
  if (typeof body.id !== 'string' || typeof body.publicKey !== 'string' || body.id.length > 1400 || body.publicKey.length > 1000) return json({ error: 'bad_passkey' }, 422);
  await run(env.DB, 'INSERT OR REPLACE INTO passkeys (id, public_key) VALUES (?, ?)', body.id, body.publicKey);
  return json({ ok: true });
}

async function summary(env) {
  const db = env.DB;
  const today = day();
  const week = day(6);
  const web = async (since) => {
    const counts = Object.fromEntries((await all(db, 'SELECT event, COUNT(*) n FROM hits WHERE day >= ? GROUP BY event', since)).map((r) => [r.event, r.n]));
    const [{ n }] = await all(db, "SELECT COUNT(DISTINCT day || visitor) n FROM hits WHERE day >= ? AND event = 'view'", since);
    return { visitors: n, view: counts.view || 0, download: counts.download || 0, patreon: counts.patreon || 0 };
  };
  const members = async (trigger, since) =>
    (await all(db, 'SELECT COUNT(DISTINCT member) n FROM patreon WHERE trigger = ? AND day >= ?', trigger, since))[0].n;
  const views = Object.fromEntries((await all(db, "SELECT day, COUNT(*) n FROM hits WHERE day >= ? AND event = 'view' GROUP BY day", week)).map((r) => [r.day, r.n]));
  const [last] = await all(db, 'SELECT MAX(at) at FROM patreon');
  return {
    server: await getState(db, 'server'),
    web: {
      today: await web(today), week: await web(week),
      days: [6, 5, 4, 3, 2, 1, 0].map((back) => ({ day: day(back), views: views[day(back)] || 0 })),
      referrers: await all(db, "SELECT referrer host, COUNT(*) views FROM hits WHERE day >= ? AND event = 'view' AND referrer != '' GROUP BY referrer ORDER BY views DESC LIMIT 5", week),
    },
    patreon: {
      configured: Boolean(env.PATREON_SECRET), lastAt: last.at,
      newToday: await members('members:create', today), newWeek: await members('members:create', week),
      paidToday: await members('members:pledge:create', today), paidWeek: await members('members:pledge:create', week),
      leftWeek: (await members('members:delete', week)) + (await members('members:pledge:delete', week)),
    },
    alerts: await all(db, 'SELECT id, at, title, body FROM alerts ORDER BY id DESC LIMIT 20'),
    pushKey: env.VAPID_PUBLIC || null,
  };
}

async function api(request, env, path) {
  const post = request.method === 'POST';
  if (post && path === '/api/login') return login(request, env);
  if (path === '/api/challenge') return json({ challenge: await challenge(env) });
  if (post && path === '/api/passkey/login') return passkeyLogin(request, env);
  if (!signedIn(request, env)) return json({ error: 'login' }, 401);
  if (!post && path === '/api/data') return json(await summary(env));
  if (!post && path === '/api/history') return json(await history.read(env.DB, new URL(request.url).searchParams.get('range')));
  if (post && path === '/api/passkey/register') return passkeyRegister(request, env);
  if (path === '/api/agents' || path.startsWith('/api/agents/')) return agents.manage(request, env, path);
  if (post && path === '/api/subscribe') {
    const { endpoint } = await request.json().catch(() => ({}));
    if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || endpoint.length > 1000) return json({ error: 'bad_subscription' }, 422);
    await run(env.DB, 'INSERT OR IGNORE INTO subs (endpoint) VALUES (?)', endpoint);
    return json({ ok: true });
  }
  if (post && path === '/api/test') {
    await alert(env, 'Prueba de aviso', 'Si ves esto, los avisos llegan.');
    return json({ ok: true });
  }
  return json({ error: 'not_found' }, 404);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    await prepare(env.DB);
    const forAssistants = await agents.route(request, env, url, { signedIn, summary });
    if (forAssistants) return forAssistants;
    if (request.method === 'POST' && pathname === '/hook/web') return webHit(request, env);
    if (request.method === 'POST' && pathname === '/hook/patreon') return patreonHook(request, env, ctx);
    if (request.method === 'POST' && pathname === '/hook/mail') return mailHook(request, env, ctx);
    if (pathname.startsWith('/api/')) return api(request, env, pathname);
    return new Response('Not found', { status: 404 });
  },

  async scheduled(event, env) {
    await prepare(env.DB);
    await watch(env);
    if (!(await getState(env.DB, 'patreon-synced')) && env.PATREON_TOKEN) {
      await setState(env.DB, 'patreon-synced', true, 3600);
      await history.syncPatreon(env).catch((error) => console.warn('patreon sync failed', String(error)));
    }
    await run(env.DB, 'DELETE FROM state WHERE until > 0 AND until < ?', now());
    await run(env.DB, 'DELETE FROM alerts WHERE at < ?', now() - 90 * 86400);
    await run(env.DB, 'DELETE FROM hits WHERE day < ?', day(400));
    await run(env.DB, 'DELETE FROM samples WHERE at < ?', now() - 2 * 86400);
    await run(env.DB, 'DELETE FROM mails WHERE at < ?', now() - 30 * 86400);
  },
};
