// The little that everything here needs of D1.
export const now = () => Math.floor(Date.now() / 1000);
export const all = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
export const run = (db, sql, ...args) => db.prepare(sql).bind(...args).run();
export const first = (db, sql, ...args) => db.prepare(sql).bind(...args).first();

export async function getState(db, key) {
  const row = await first(db, 'SELECT value, until FROM state WHERE key = ?', key);
  return row && (!row.until || row.until > now()) ? JSON.parse(row.value) : null;
}

export const setState = (db, key, value, seconds = 0) =>
  run(db, 'INSERT OR REPLACE INTO state (key, value, until) VALUES (?, ?, ?)', key, JSON.stringify(value), seconds ? now() + seconds : 0);

/** Counts one more `key` in the current window and says whether it is still within `limit`. */
export async function within(db, key, limit, seconds) {
  const slot = `${key}:${Math.floor(now() / seconds)}`;
  const count = ((await getState(db, slot)) || 0) + 1;
  if (count <= limit) await setState(db, slot, count, seconds);
  return count <= limit;
}
