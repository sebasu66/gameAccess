// What the charts draw: one reading a minute (kept two days), one row a day (kept), and who pays on Patreon now.
export const TABLES = [
  'CREATE TABLE IF NOT EXISTS samples (at INTEGER PRIMARY KEY, base INTEGER, trial INTEGER, plus INTEGER, downloading INTEGER, paid INTEGER)',
  'CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, base INTEGER, trial INTEGER, plus INTEGER, downloading INTEGER, paid INTEGER)',
  'CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, paid INTEGER)',
  'CREATE TABLE IF NOT EXISTS mails (id TEXT PRIMARY KEY, at INTEGER, sender TEXT, subject TEXT)',
];
const BUCKET = 900; // a quarter of an hour in the 24-hour view
const DAYS = 30;
const LEVELS = ['base', 'trial', 'plus', 'downloading', 'paid'];

const dayOf = (at) => new Date((at - 3 * 3600) * 1000).toISOString().slice(0, 10); // Argentina
const all = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
const isPaid = (a) => (a.patron_status === 'active_patron' && Number(a.currently_entitled_amount_cents) > 0 ? 1 : 0);

export async function member(db, id, trigger, attributes) {
  if (trigger === 'members:delete') await db.prepare('DELETE FROM members WHERE id = ?').bind(id).run();
  else await db.prepare('INSERT OR REPLACE INTO members (id, paid) VALUES (?, ?)').bind(id, trigger === 'members:pledge:delete' ? 0 : isPaid(attributes)).run();
}

/** With the creator's token the count is Patreon's own; without it, it is what the webhooks have told since day one. */
export async function syncPatreon(env) {
  const get = async (path) => {
    const reply = await fetch(`https://www.patreon.com/api/oauth2/v2/${path}`, { headers: { Authorization: `Bearer ${env.PATREON_TOKEN}` }, signal: AbortSignal.timeout(20000) });
    if (!reply.ok) throw Error(`Patreon ${reply.status}`);
    return reply.json();
  };
  const campaign = (await get('campaigns')).data[0].id;
  const rows = [];
  let cursor = '';
  do {
    const page = await get(`campaigns/${campaign}/members?fields%5Bmember%5D=patron_status,currently_entitled_amount_cents&page%5Bcount%5D=1000${cursor && `&page%5Bcursor%5D=${encodeURIComponent(cursor)}`}`);
    rows.push(...page.data);
    cursor = page.meta?.pagination?.cursors?.next || '';
  } while (cursor);
  const insert = env.DB.prepare('INSERT OR REPLACE INTO members (id, paid) VALUES (?, ?)');
  await env.DB.batch([env.DB.prepare('DELETE FROM members'), ...rows.map((r) => insert.bind(r.id, isPaid(r.attributes)))]);
}

/** `data` is the server's answer, or null when it gave none: the connected counts are then left blank, not zero. */
export async function sample(db, data) {
  const at = Math.floor(Date.now() / 60000) * 60;
  const c = data?.clients;
  const [{ paid }] = await all(db, 'SELECT COUNT(*) paid FROM members WHERE paid = 1');
  const values = [c?.base ?? null, c?.trial ?? null, c?.plus ?? null, c?.downloading ?? null, paid];
  await db.prepare('INSERT OR REPLACE INTO samples VALUES (?, ?, ?, ?, ?, ?)').bind(at, ...values).run();
  // A day keeps the highest of its readings, and the last count of who pays.
  const keep = LEVELS.slice(0, 4).map((k) => `${k} = MAX(COALESCE(${k}, excluded.${k}), COALESCE(excluded.${k}, ${k}))`).join(', ');
  await db.prepare(`INSERT INTO days VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (day) DO UPDATE SET ${keep}, paid = excluded.paid`).bind(dayOf(at), ...values).run();
}

/** Points oldest first: {t, visits, downloads, newPaid, base, trial, plus, downloading, paid}; null is "not known". */
export async function read(db, range) {
  const month = range === 'month';
  const now = Math.floor(Date.now() / 1000);
  const keys = month
    ? Array.from({ length: DAYS }, (_, i) => dayOf(now - (DAYS - 1 - i) * 86400))
    : Array.from({ length: 96 }, (_, i) => Math.floor(now / BUCKET) * BUCKET - (95 - i) * BUCKET);
  const column = month ? 'day' : `(at / ${BUCKET}) * ${BUCKET}`;
  const [filter, from] = month ? ['day >= ?', keys[0]] : ['at >= ?', keys[0]];
  const byKey = (rows) => new Map(rows.map((r) => [r.k, r]));
  const hits = byKey(await all(db, `SELECT ${column} k, SUM(event = 'view') visits, SUM(event = 'download') downloads FROM hits WHERE ${filter} GROUP BY k`, from));
  const levels = byKey(await all(db, month
    ? 'SELECT day k, base, trial, plus, downloading, paid FROM days WHERE day >= ?'
    : `SELECT ${column} k, MAX(base) base, MAX(trial) trial, MAX(plus) plus, MAX(downloading) downloading, MAX(paid) paid FROM samples WHERE at >= ? GROUP BY k`, from));
  const joined = byKey(await all(db, month
    ? "SELECT day k, COUNT(DISTINCT member) n FROM patreon WHERE trigger = 'members:pledge:create' AND day >= ? GROUP BY k"
    : `SELECT ${column} k, COUNT(DISTINCT member) n FROM patreon WHERE trigger = 'members:pledge:create' AND at >= ? GROUP BY k`, from));
  return {
    range: month ? 'month' : 'day',
    points: keys.map((k) => ({
      t: k, visits: hits.get(k)?.visits || 0, downloads: hits.get(k)?.downloads || 0, newPaid: joined.get(k)?.n || 0,
      ...Object.fromEntries(LEVELS.map((name) => [name, levels.get(k)?.[name] ?? null])),
    })),
  };
}
