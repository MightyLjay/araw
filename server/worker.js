// Araw's server. It keeps you signed in to Google and saves your to-dos, so every device shows the
// same day. Your browser reads mail and calendar from Google itself, so they don't pass through here.
// All that is kept of an email is the title of a to-do you made from it, and that you answered it.
// All that is kept of your calendar is in the record of each day (pages.js), and that is encrypted.
import { GOOGLE_CLIENT_ID } from '../public/js/config.js';
import { isPlace } from '../public/js/weather.js';
import { readRepos } from './github.js';
import * as google from './google.js';
import * as pages from './pages.js';
import * as photos from './photos.js';
import { fingerprint, random, seal, unseal } from './vault.js';

const DAY = 864e5;
const STAY = 90 * DAY; // how long a browser stays signed in without being used
const SESSION = '__Host-araw';
const TRIP = '__Host-araw-trip'; // what is remembered while you're away at Google
const VIEWS = ['today', 'calendar', 'inbox', 'projects'];
const KEYS = /^(task|event|done|plan|answered|changed|project)\/[^\s]{1,180}$/;
const CITY = 'setting/city'; // the city for the weather. It travels on its own, so an Araw that doesn't know it never meets it
const MOST = { items: 2000, value: 10000, body: 600000, pages: 900000 };

class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/* ---------- answers and cookies ---------- */

const reply = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
const cookie = (name, value, seconds, sameSite = 'Strict') => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=${sameSite}`;
const cookies = (request) => Object.fromEntries((request.headers.get('cookie') ?? '').split(/;\s*/).map((c) => c.split(/=(.*)/s).slice(0, 2)));
function go(to, ...set) {
  const headers = new Headers({ location: to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  for (const c of set) headers.append('set-cookie', c);
  return new Response(null, { status: 303, headers });
}

/** Another site open in the same browser can't use your sign-in. */
function mustBeOurs(request, url) {
  const site = request.headers.get('sec-fetch-site');
  const origin = request.headers.get('origin');
  if ((site && site !== 'same-origin') || (origin && origin !== url.origin) || (request.method !== 'GET' && !origin)) throw new Problem(403, 'Not allowed');
}

async function session({ request, env, now }) {
  const code = cookies(request)[SESSION];
  if (!code) return null;
  const hash = await fingerprint(code);
  const found = await env.DB.prepare('SELECT s.owner, s.until, o.google FROM sessions s JOIN owners o ON o.id = s.owner WHERE s.hash = ? AND s.until > ?').bind(hash, now).first();
  return found && { ...found, hash, code };
}
async function mustBeIn(c) {
  const found = await session(c);
  if (!found) throw new Problem(401, 'Sign in first');
  return found;
}

/* ---------- signing in ---------- */

async function start({ env, url }) {
  if (!GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.OWNER_EMAIL || !env.VAULT_KEY) return go('/?signin=unready');
  const back = VIEWS.includes(url.searchParams.get('back')) ? url.searchParams.get('back') : 'today';
  const ask = url.searchParams.has('ask');
  const [state, verifier] = [random(), random()];
  return go(await google.signInAddress(env, url, { state, verifier, ask }), cookie(TRIP, [state, verifier, back, ask ? 1 : 0].join('.'), 600, 'Lax'));
}

async function callback({ request, env, url, now }) {
  const [state, verifier, back, asked] = (cookies(request)[TRIP] ?? '').split('.');
  const home = (how, ...set) => go(`/?signin=${how}#${VIEWS.includes(back) ? back : 'today'}`, cookie(TRIP, '', 0, 'Lax'), ...set);
  if (!state || url.searchParams.get('state') !== state) return home('expired');
  if (url.searchParams.has('error')) return home(url.searchParams.get('error') === 'access_denied' ? 'cancelled' : 'failed');

  let answer;
  try { answer = await google.tradeCode(env, url, url.searchParams.get('code') ?? '', verifier); } catch (error) { console.error(`Signing in: ${error.message}`); return home('failed'); }
  const person = google.whoIs(answer.id_token, now);
  if (!person || person.email !== env.OWNER_EMAIL.trim().toLowerCase()) {
    await google.revoke(env, url, answer.refresh_token ?? answer.access_token).catch(() => {});
    return home('other');
  }

  // Google hands over a lasting key only when it shows its permission boxes.
  const key = answer.refresh_token ? await seal(env.VAULT_KEY, person.id, answer.refresh_token) : null;
  const known = await env.DB.prepare('SELECT google FROM owners WHERE id = ?').bind(person.id).first();
  if (!key && !known?.google) return asked === '1' ? home('failed') : go(`/api/google/start?ask&back=${back}`);

  const code = random();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO owners (id, google, era) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET google = coalesce(?2, google)').bind(person.id, key, random(6)),
    env.DB.prepare('INSERT INTO sessions (hash, owner, until) VALUES (?, ?, ?)').bind(await fingerprint(code), person.id, now + STAY),
  ]);
  return home('done', cookie(SESSION, code, STAY / 1000));
}

/** Whether this browser is signed in. Using Araw keeps it that way. */
async function me(c) {
  mustBeOurs(c.request, c.url);
  const found = await session(c);
  if (!found) return reply({ server: true, in: false });
  const old = found.until < c.now + STAY - 7 * DAY;
  if (old) await c.env.DB.prepare('UPDATE sessions SET until = ? WHERE hash = ?').bind(c.now + STAY, found.hash).run();
  return reply({ server: true, in: true, google: Boolean(found.google) }, 200, old ? { 'set-cookie': cookie(SESSION, found.code, STAY / 1000) } : {});
}

/** The Google key. One that was locked with another VAULT_KEY is as good as taken back. */
const open = (env, owner, key) => unseal(env.VAULT_KEY, owner, key).catch((error) => {
  throw Object.assign(new Error(`The Google key can't be opened: ${error.message}`), error.name === 'OperationError' && { code: 'invalid_grant' });
});

/** A pass to Google for this browser. It lasts an hour, and isn't kept here. */
async function pass(c) {
  mustBeOurs(c.request, c.url);
  const { owner, google: key } = await mustBeIn(c);
  if (!key) throw new Problem(409, 'Google needs you to sign in again.');
  try {
    const answer = await google.renew(c.env, c.url, await open(c.env, owner, key));
    return reply({ value: answer.access_token, seconds: answer.expires_in, scope: answer.scope });
  } catch (error) {
    if (error.code !== 'invalid_grant') { console.error(`Renewing: ${error.message}`); throw new Problem(502, "Google can't be reached right now."); }
    // Taken back at Google, or the password changed. Leave a newer key alone.
    await c.env.DB.prepare('UPDATE owners SET google = NULL WHERE id = ? AND google = ?').bind(owner, key).run();
    throw new Problem(409, 'Google needs you to sign in again.');
  }
}

async function signOut(c) {
  mustBeOurs(c.request, c.url);
  const found = await session(c);
  if (found) await c.env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(found.hash).run();
  return reply({ ok: true }, 200, { 'set-cookie': cookie(SESSION, '', 0) });
}

/** Deletes everything kept here, on every device, and gives the key back to Google. */
async function erase(c) {
  mustBeOurs(c.request, c.url);
  const { owner, google: key } = await mustBeIn(c);
  // Google answers 400 when the key is no good any more, and then there is nothing left to give back.
  const back = !key || await open(c.env, owner, key).then((k) => google.revoke(c.env, c.url, k)).then((r) => r.ok || r.status === 400, () => false);
  await c.env.DB.batch(['DELETE FROM items WHERE owner = ?', 'DELETE FROM pages WHERE owner = ?', 'DELETE FROM photos WHERE owner = ?', 'DELETE FROM gym WHERE owner = ?', 'DELETE FROM sessions WHERE owner = ?', 'DELETE FROM owners WHERE id = ?'].map((sql) => c.env.DB.prepare(sql).bind(owner)));
  return reply({ ok: true, google: back }, 200, { 'set-cookie': cookie(SESSION, '', 0) });
}

/* ---------- saving ---------- */

/** What a device sent, checked. Its clock may be off, so its times are moved to this one's. */
function readChanges(body, now) {
  const { since, items, now: theirs, city } = body ?? {};
  if (!Number.isSafeInteger(since) || since < 0 || !Number.isFinite(theirs) || !Array.isArray(items) || items.length > MOST.items) throw new Problem(400, "That can't be saved.");
  if (city !== undefined && !(isPlace(city) && Number.isFinite(city.at))) throw new Problem(400, "That can't be saved.");
  const when = (at) => Math.round(Math.min(now, at + now - theirs));
  const rows = items.map((item) => {
    const v = item?.gone ? null : JSON.stringify(item?.value);
    if (typeof item?.key !== 'string' || !KEYS.test(item.key) || !Number.isFinite(item.at) || v === undefined || v?.length > MOST.value) throw new Problem(400, "That can't be saved.");
    return { k: item.key, v, at: when(item.at) };
  });
  if (city) rows.push({ k: CITY, v: JSON.stringify({ name: city.name, lat: city.lat, lon: city.lon }), at: when(city.at) });
  return { since, rows };
}

async function sentBody(request, most) {
  const text = await request.text();
  if (text.length > most) throw new Problem(413, "That's too much to save at once.");
  try { return JSON.parse(text); } catch { throw new Problem(400, "That can't be saved."); }
}

/** Takes in what changed on one device and answers with what changed on the others. The newest wins. */
async function sync(c) {
  mustBeOurs(c.request, c.url);
  const { owner } = await mustBeIn(c);
  const body = await sentBody(c.request, MOST.body);
  const { since, rows } = readChanges(body, c.now);
  const { DB } = c.env;
  const sent = JSON.stringify(rows);
  const steps = [
    DB.prepare('SELECT seq, era FROM owners WHERE id = ?').bind(owner),
    // Also the ones just sent, as they ended up: another device may have had a newer one.
    // Written as two questions, so each uses its own index and an ordinary look reads almost nothing.
    DB.prepare(`SELECT key, value, at FROM items WHERE owner = ?1 AND seq > ?2
      UNION SELECT key, value, at FROM items WHERE owner = ?1 AND key IN (SELECT json_extract(value, '$.k') FROM json_each(?3))
      UNION SELECT key, value, at FROM items WHERE owner = ?1 AND key = ?4`).bind(owner, since, sent, CITY), // the city every time, as it is only one row
  ];
  if (rows.length) {
    steps.unshift(
      DB.prepare('UPDATE owners SET seq = seq + 1 WHERE id = ?').bind(owner),
      DB.prepare(`INSERT INTO items (owner, key, value, at, seq)
        SELECT ?1, json_extract(value, '$.k'), json_extract(value, '$.v'), json_extract(value, '$.at'), (SELECT seq FROM owners WHERE id = ?1) FROM json_each(?2) WHERE true
        ON CONFLICT (owner, key) DO UPDATE SET value = excluded.value, at = excluded.at, seq = excluded.seq WHERE excluded.at >= items.at`).bind(owner, sent),
    );
  }
  const [[mine], items] = (await DB.batch(steps)).slice(-2).map((r) => r.results); // all of it happens, or none
  const city = items.find(({ key }) => key === CITY);
  return reply({ seq: mine?.seq ?? 0, era: mine?.era, ...(city && { city: { ...JSON.parse(city.value), at: city.at } }), items: items.filter((item) => item !== city).map(({ key, value, at }) => (value === null ? { key, gone: true, at } : { key, value: JSON.parse(value), at })) });
}

/** The same for your journal and your gym, which are encrypted and never cleaned up. */
const withPages = (book, name) => async (c) => {
  mustBeOurs(c.request, c.url);
  const { owner } = await mustBeIn(c);
  const body = await sentBody(c.request, MOST.pages);
  const answer = await pages.exchange({ DB: c.env.DB, secret: c.env.VAULT_KEY, owner, now: c.now, book }, body).catch((error) => {
    if (error.name !== 'OperationError') throw error;
    console.error(`Your ${name}: ${error.message}`); // locked with another VAULT_KEY, or changed by someone else
    throw new Problem(500, `Your ${name} can't be opened on the server. What this device has is still here.`);
  });
  if (!answer) throw new Problem(400, "That can't be saved.");
  return reply(answer);
};

/** The photos of your journal: one route for each thing that can be done with them. */
const withPhotos = (run) => async (c) => {
  mustBeOurs(c.request, c.url);
  const { owner } = await mustBeIn(c);
  try {
    return await run({ DB: c.env.DB, secret: c.env.VAULT_KEY, owner, now: c.now, url: c.url, request: c.request });
  } catch (error) {
    if (error instanceof photos.Refused) throw new Problem(error.status, error.message);
    if (error.name !== 'OperationError') throw error;
    console.error(`Photos: ${error.message}`);
    throw new Problem(500, "That photo can't be opened on the server.");
  }
};
async function sendPhoto(c) {
  const bytes = await photos.get(c);
  if (!bytes) throw new photos.Refused(404, "That photo isn't online.");
  return new Response(bytes, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}

/* ---------- your projects ---------- */

/** Your projects from GitHub, for you only. They pass through here and none of it is saved. */
async function projects(c) {
  mustBeOurs(c.request, c.url);
  await mustBeIn(c);
  if (!c.env.GITHUB_KEY) return reply({ connected: false, projects: [] });
  try {
    return reply({ connected: true, projects: await readRepos(c.env, c) });
  } catch (error) {
    console.error(`Projects: ${error.message}`);
    throw new Problem(error.status ?? 502, error.says ?? "Your projects can't be read right now.");
  }
}

/* ---------- the way in ---------- */

const ROUTES = {
  'GET /api/me': me, 'GET /api/google/start': start, 'GET /api/google/callback': callback,
  'GET /api/google/pass': pass, 'GET /api/projects': projects, 'POST /api/sync': sync, 'POST /api/journal': withPages(pages.JOURNAL, 'journal'), 'POST /api/gym': withPages(pages.GYM, 'gym'),
  'GET /api/photos': withPhotos(async (c) => reply(await photos.list(c))), 'GET /api/photo': withPhotos(sendPhoto), 'PUT /api/photo': withPhotos(async (c) => reply(await photos.put(c))),
  'POST /api/photos/drop': withPhotos(async (c) => reply(await photos.drop(c, await sentBody(c.request, 30000)))),
  'POST /api/signout': signOut, 'POST /api/erase': erase,
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const route = ROUTES[`${request.method} ${url.pathname}`];
    if (!route) return url.pathname.startsWith('/api/') || !env.ASSETS ? reply({ error: 'Not found' }, 404) : env.ASSETS.fetch(request);
    try {
      return await route({ request, env, url, now: Date.now() });
    } catch (error) {
      if (error instanceof Problem) return reply({ error: error.message }, error.status);
      console.error(`${url.pathname}: ${error.message}`);
      return reply({ error: 'Something went wrong on the server.' }, 500);
    }
  },

  /** Once a day: old sign-ins, days gone by, and deletions every device has heard about. */
  async scheduled(event, env) {
    const now = event.scheduledTime;
    const longAgo = new Date(now - STAY).toISOString().slice(0, 10);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE until < ?').bind(now),
      // Tasks finished a month ago and events long over are deleted here, and every device hears about it.
      env.DB.prepare('UPDATE owners SET seq = seq + 1'),
      env.DB.prepare(`UPDATE items SET value = NULL, at = ?1, seq = (SELECT seq FROM owners WHERE id = items.owner) WHERE (owner, key) IN (
        SELECT t.owner, t.key FROM items d JOIN items t ON t.owner = d.owner AND t.key = 'task/' || substr(d.key, 17)
          WHERE d.key LIKE 'done/%' AND d.value = 'true' AND d.at < ?2 AND t.value IS NOT NULL AND t.at <= d.at
        UNION SELECT owner, key FROM items WHERE key LIKE 'event/%' AND value IS NOT NULL AND coalesce(json_extract(value, '$.last'), json_extract(value, '$.date')) < ?3)`).bind(now, now - 30 * DAY, longAgo),
      env.DB.prepare(`DELETE FROM items WHERE (at < ?1 AND (value IS NULL OR key LIKE 'answered/%')) OR (at < ?2 AND key LIKE 'plan/%')`).bind(now - STAY, now - 30 * DAY),
      // "done/2026-12-28/x" stays for as long as task x is still here, or x would look unfinished again.
      env.DB.prepare(`DELETE FROM items WHERE at < ?1 AND key LIKE 'done/%' AND NOT EXISTS
        (SELECT 1 FROM items t WHERE t.owner = items.owner AND t.key = 'task/' || substr(items.key, 17) AND t.value IS NOT NULL)`).bind(now - 30 * DAY),
    ]);
  },
};
