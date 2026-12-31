// The journal online, and the gym, which is kept the same way in a table of its own. Every page is
// encrypted before it goes into the database, and nothing in it is ever cleaned up. A change counts only if it was made to the newest version. Otherwise the device
// gets that version back, puts the two together and tries again, so no words are lost.
import { seal, unseal } from './vault.js';

/** What each table may hold, and what its encryption is tied to, so a page can't be moved to another owner, key or table. */
export const JOURNAL = { table: 'pages', keys: /^(?:(?:day|entry)\/\d{4}-\d\d-\d\d|habit\/[\w-]{1,60}|lock)$/, placeOf: (owner, key) => `${owner}/${key}` };
export const GYM = { table: 'gym', keys: /^(?:body\/\d{4}-\d\d-\d\d|(?:workout|routine|exercise)\/[\w-]{1,80}|profile)$/, placeOf: (owner, key) => `${owner}/gym/${key}` };
const MOST = { items: 60, value: 200000 };
// In one answer: this many pages, and about this many characters. Opening more would take longer than
// the 10 ms that the free plan gives each message.
const ROWS = 40;
const ROOM = 160000;

/** The changes a device sent, or null if they make no sense. A page is text to the server: it doesn't look inside. */
function read({ era, after, items, now: theirs }, now, keys) {
  const right = (era === undefined || typeof era === 'string') && Array.isArray(items) && items.length <= MOST.items && Number.isFinite(theirs)
    && Array.isArray(after) && Number.isSafeInteger(after[0]) && typeof after[1] === 'string' && after[1].length < 200
    && items.every((i) => typeof i?.key === 'string' && keys.test(i.key) && Number.isFinite(i.at) && Number.isSafeInteger(i.base) && (i.gone === true || (typeof i.value === 'string' && i.value.length <= MOST.value)))
    && new Set(items.map((i) => i.key)).size === items.length;
  return right ? items.map((i) => ({ k: i.key, v: i.gone ? null : i.value, at: Math.round(Math.min(now, i.at + now - theirs)), base: i.base })) : null;
}

/** Takes in changed pages, and answers with the ones that are new since `after`: [seq, key] of the last one seen. */
export async function exchange({ DB, secret, owner, now, book = JOURNAL }, body) {
  const { table, keys, placeOf } = book;
  const rows = read(body ?? {}, now, keys);
  if (!rows) return null;
  const sealed = await Promise.all(rows.map(async (r) => ({ ...r, v: r.v === null ? null : await seal(secret, placeOf(owner, r.k), r.v) })));
  const sent = JSON.stringify(sealed);
  const [seq, key] = body.after;
  const steps = [
    DB.prepare('SELECT seq, era FROM owners WHERE id = ?').bind(owner),
    // The ones just sent, as they ended up.
    DB.prepare(`SELECT key, value, at, seq FROM ${table} WHERE owner = ?1 AND key IN (SELECT json_extract(value, '$.k') FROM json_each(?2))`).bind(owner, sent),
    // As many of the next ones as fit in an answer, and always at least one.
    DB.prepare(`SELECT key, value, at, seq, total FROM (
        SELECT *, count(*) OVER () AS total, sum(coalesce(length(value), 0)) OVER (ORDER BY seq, key) - coalesce(length(value), 0) AS before FROM (
          SELECT key, value, at, seq FROM ${table} WHERE owner = ?1 AND (seq, key) > (?2, ?3) ORDER BY seq, key LIMIT ${ROWS}))
      WHERE before < ${ROOM} ORDER BY seq, key`).bind(owner, seq, key),
  ];
  if (rows.length) {
    steps.unshift(
      DB.prepare('UPDATE owners SET seq = seq + 1 WHERE id = ?').bind(owner),
      DB.prepare(`INSERT INTO ${table} (owner, key, value, at, seq)
        SELECT ?1, json_extract(value, '$.k'), json_extract(value, '$.v'), json_extract(value, '$.at'), (SELECT seq FROM owners WHERE id = ?1) FROM json_each(?2)
          WHERE json_extract(value, '$.base') = coalesce((SELECT seq FROM ${table} WHERE owner = ?1 AND key = json_extract(json_each.value, '$.k')), 0)
            AND coalesce(?3, (SELECT era FROM owners WHERE id = ?1)) = (SELECT era FROM owners WHERE id = ?1)
        ON CONFLICT (owner, key) DO UPDATE SET value = excluded.value, at = excluded.at, seq = excluded.seq`).bind(owner, sent, body.era ?? null), // a device that doesn't know yet that everything was deleted starts over first
    );
  }
  const [[mine], own, next] = (await DB.batch(steps)).slice(-3).map((r) => r.results); // all of it happens, or none
  const asked = new Set(rows.map((r) => r.k));
  const taken = (row) => rows.length > 0 && asked.has(row.key) && row.seq === mine.seq;
  const found = [...new Map([...own, ...next].map((row) => [row.key, row])).values()];
  const last = next.at(-1);
  return {
    era: mine.era, seq: mine.seq,
    after: last ? [last.seq, last.key] : [seq, key],
    more: Boolean(last) && (last.total === ROWS || next.length < last.total),
    items: await Promise.all(found.map(async (row) => {
      const { at, seq: version } = row;
      if (taken(row)) return { key: row.key, at, seq: version, taken: true };
      return row.value === null ? { key: row.key, gone: true, at, seq: version } : { key: row.key, value: await unseal(secret, placeOf(owner, row.key), row.value), at, seq: version };
    })),
  };
}
