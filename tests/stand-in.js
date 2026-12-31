// A server for the tests: the real one, with a database in memory and a pretend Google.
import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { GOOGLE_CLIENT_ID } from '../public/js/config.js';
import worker from '../server/worker.js';

export const HOME = 'https://araw.example';
export const DAY = 864e5;
export const ME = { sub: '1001', email: 'mika@example.com', email_verified: true };

/** Cloudflare's database, played by the SQLite that comes with Node. */
function database() {
  const db = new DatabaseSync(':memory:');
  const folder = new URL('../migrations/', import.meta.url);
  for (const file of readdirSync(folder).sort()) db.exec(readFileSync(new URL(file, folder), 'utf8'));
  const prepare = (sql) => {
    let values = [];
    const all = () => ({ results: db.prepare(sql).all(...values).map((r) => ({ ...r })) });
    return { bind(...v) { values = v; return this; }, all, first: async () => all().results[0] ?? null, run: async () => all() };
  };
  return { raw: db, prepare, async batch(steps) { db.exec('BEGIN'); try { const done = steps.map((s) => s.all()); db.exec('COMMIT'); return done; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}

export function setUp(t) {
  const DB = database();
  const env = { DB, GOOGLE_CLIENT_SECRET: 'client-secret', OWNER_EMAIL: 'Mika@Example.com', VAULT_KEY: randomBytes(32).toString('base64') };
  const google = { person: ME, key: 'lasting-key', scope: 'openid calendar gmail', asked: [], dead: false };
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    const fields = Object.fromEntries(body);
    google.asked.push([new URL(url).pathname, fields]);
    if (url.endsWith('/revoke')) return new Response('{}', { status: google.down ? 503 : 200 });
    if (fields.grant_type === 'refresh_token') return google.dead ? Response.json({ error: 'invalid_grant' }, { status: 400 }) : Response.json({ access_token: `pass-for-${fields.refresh_token}`, expires_in: 3599, scope: google.scope });
    if (fields.code !== 'good') return Response.json({ error: 'invalid_grant' }, { status: 400 });
    const claims = { iss: 'https://accounts.google.com', aud: GOOGLE_CLIENT_ID, exp: Date.now() / 1000 + 3600, ...google.person };
    return Response.json({ access_token: 'first-pass', refresh_token: google.key, expires_in: 3599, id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` });
  });

  /** A browser: it keeps its cookies and says where a request came from. */
  const browser = () => {
    const jar = new Map();
    const send = async (path, { method = 'GET', body, headers = {} } = {}) => {
      const answer = await worker.fetch(new Request(HOME + path, { method, body, headers: { cookie: [...jar].map((c) => c.join('=')).join('; '), ...headers } }), env);
      for (const set of answer.headers.getSetCookie()) { const [, name, value] = set.match(/^([^=]+)=([^;]*)/); if (/Max-Age=0/.test(set)) jar.delete(name); else jar.set(name, value); }
      return answer;
    };
    const ours = { 'sec-fetch-site': 'same-origin', origin: HOME };
    const get = async (path) => { const a = await send(path, { headers: ours }); return [a.status, await a.json()]; };
    const post = async (path, body = {}) => { const a = await send(path, { method: 'POST', body: JSON.stringify(body), headers: ours }); return [a.status, await a.json()]; };
    async function signIn({ code = 'good', path = '/api/google/start?back=calendar', ...more } = {}) {
      const away = new URL((await send(path)).headers.get('location'), HOME);
      const back = new URLSearchParams({ state: away.searchParams.get('state'), code, ...more });
      return { away, answer: await send(`/api/google/callback?${back}`) };
    }
    return { jar, send, get, post, signIn };
  };
  return { env, google, browser, rows: (sql) => DB.raw.prepare(sql).all() };
}
