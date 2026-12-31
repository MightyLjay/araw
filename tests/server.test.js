import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { again, batch, note, sameDay, take, together, unsent } from '../public/js/sync.js';
import { seal, unseal } from '../server/vault.js';
import worker from '../server/worker.js';
import { DAY, HOME, ME, setUp } from './stand-in.js';

test('signing in keeps you signed in, and nothing secret is stored in the open', async (t) => {
  const { browser, google, rows } = setUp(t);
  const b = browser();
  assert.deepEqual(await b.get('/api/me'), [200, { server: true, in: false }]);
  const { away, answer } = await b.signIn();
  assert.equal(away.origin + away.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(away.searchParams.get('redirect_uri'), `${HOME}/api/google/callback`);
  assert.equal(away.searchParams.get('access_type'), 'offline');
  assert.doesNotMatch(away.href, /mika|secret/i, "a visitor who presses it learns nothing about the owner");
  assert.equal(answer.headers.get('location'), '/?signin=done#calendar');
  const set = answer.headers.getSetCookie().find((c) => c.startsWith('__Host-araw='));
  assert.match(set, /; Path=\/; Max-Age=7776000; HttpOnly; Secure; SameSite=Strict$/);
  assert.deepEqual(await b.get('/api/me'), [200, { server: true, in: true, google: true }]);
  assert.deepEqual(await b.get('/api/google/pass'), [200, { value: 'pass-for-lasting-key', seconds: 3599, scope: 'openid calendar gmail' }]);
  const [, { code_verifier: verifier }] = google.asked[0];
  assert.ok(verifier.length >= 43, 'the code only works for the browser that asked for it');

  const stored = JSON.stringify([rows('SELECT * FROM owners'), rows('SELECT * FROM sessions')]);
  for (const secret of ['lasting-key', 'mika', b.jar.get('__Host-araw')]) assert.ok(!stored.includes(secret), secret);
});

test('only the owner gets in', async (t) => {
  const { browser, env, google, rows } = setUp(t);
  for (const person of [{ ...ME, email: 'someone@example.com' }, { ...ME, email_verified: false }, { ...ME, aud: 'another-app' }, { ...ME, iss: 'https://evil.example' }, { ...ME, exp: 1 }]) {
    google.person = person;
    const b = browser();
    const { answer } = await b.signIn();
    assert.equal(answer.headers.get('location'), '/?signin=other#calendar');
    assert.equal(b.jar.size, 0);
  }
  assert.equal(google.asked.filter(([path]) => path === '/revoke').length, 5, 'their key is given back');
  assert.equal(rows('SELECT * FROM owners').length, 0);
  google.person = ME;
  delete env.OWNER_EMAIL;
  assert.equal((await browser().send('/api/google/start')).headers.get('location'), '/?signin=unready', 'closed until an owner is set');
});

test('a sign-in that was not started here is refused', async (t) => {
  const { browser } = setUp(t);
  const stranger = browser();
  assert.match((await stranger.send('/api/google/callback?state=x&code=good')).headers.get('location'), /expired/);
  assert.match((await browser().signIn({ state: 'x' })).answer.headers.get('location'), /expired/);
  assert.match((await browser().signIn({ error: 'access_denied' })).answer.headers.get('location'), /cancelled/);
  assert.match((await browser().signIn({ code: 'bad' })).answer.headers.get('location'), /failed/);
  assert.match((await browser().signIn({ path: '/api/google/start?back=//evil.example' })).answer.headers.get('location'), /^\/\?signin=done#today$/);
});

test('a second device reuses the key, and asks for one when there is none', async (t) => {
  const { browser, google } = setUp(t);
  google.key = undefined; // Google leaves it out when you've allowed Araw before
  const phone = browser();
  const first = await phone.signIn();
  assert.equal(first.answer.headers.get('location'), '/api/google/start?ask&back=calendar');
  assert.equal(phone.jar.has('__Host-araw'), false);
  google.key = 'lasting-key';
  const { away } = await phone.signIn({ path: '/api/google/start?ask&back=calendar' });
  assert.equal(away.searchParams.get('prompt'), 'consent');
  google.key = undefined;
  const laptop = browser();
  assert.match((await laptop.signIn()).answer.headers.get('location'), /done/);
  assert.equal((await laptop.get('/api/google/pass'))[1].value, 'pass-for-lasting-key');
});

test('other sites and signed-out browsers get nothing', async (t) => {
  const { browser, rows } = setUp(t);
  const b = browser();
  await b.signIn();
  for (const headers of [{ 'sec-fetch-site': 'cross-site' }, { origin: 'https://evil.example' }, { 'sec-fetch-site': 'same-site', origin: 'https://other.example' }]) {
    for (const [path, method] of [['/api/me', 'GET'], ['/api/google/pass', 'GET'], ['/api/sync', 'POST'], ['/api/signout', 'POST'], ['/api/erase', 'POST']]) {
      assert.equal((await b.send(path, { method, headers, ...(method === 'POST' && { body: '{}' }) })).status, 403, `${method} ${path}`);
    }
  }
  assert.equal((await b.send('/api/erase', { method: 'POST', body: '{}' })).status, 403, 'a request that hides where it is from');
  assert.equal(rows('SELECT * FROM owners').length, 1);
  const out = browser();
  for (const [path, method] of [['/api/google/pass', 'get'], ['/api/sync', 'post'], ['/api/erase', 'post']]) assert.equal((await out[method](path))[0], 401);
  assert.equal((await b.get('/api/nothing'))[0], 404);
});

test('a key that stopped working is forgotten, and you can sign in again', async (t) => {
  const { browser, google, rows } = setUp(t);
  const b = browser();
  await b.signIn();
  google.dead = true;
  assert.equal((await b.get('/api/google/pass'))[0], 409);
  assert.equal(rows('SELECT google FROM owners')[0].google, null);
  assert.deepEqual((await b.get('/api/me'))[1], { server: true, in: true, google: false }, 'your to-dos still work');
  google.dead = false;
  google.key = 'newer-key';
  await b.signIn();
  assert.equal((await b.get('/api/google/pass'))[1].value, 'pass-for-newer-key');
});

test('signing out ends this browser only, and deleting ends them all', async (t) => {
  const { browser, google, rows } = setUp(t);
  const [phone, laptop] = [browser(), browser()];
  await phone.signIn();
  await laptop.signIn();
  const stolen = phone.jar.get('__Host-araw');
  await phone.post('/api/signout');
  phone.jar.set('__Host-araw', stolen);
  assert.equal((await phone.get('/api/me'))[1].in, false, 'the old cookie is no use any more');
  assert.equal((await laptop.get('/api/me'))[1].in, true);
  await laptop.post('/api/sync', { since: 0, now: Date.now(), items: [{ key: 'task/a', value: { id: 'a' }, at: Date.now() }] });
  await laptop.post('/api/erase');
  assert.deepEqual(['owners', 'sessions', 'items'].map((name) => rows(`SELECT * FROM ${name}`).length), [0, 0, 0]);
  assert.deepEqual(google.asked.at(-1), ['/revoke', { token: 'lasting-key' }]);
});

test('the newest change wins, whatever the clocks say', async (t) => {
  const { browser } = setUp(t);
  const [phone, laptop] = [browser(), browser()];
  await phone.signIn();
  await laptop.signIn();
  const save = async (b, since, items, off = 0) => (await b.post('/api/sync', { since, now: Date.now() + off, items: items.map((i) => ({ at: Date.now() + off, ...i })) }))[1];
  const first = await save(phone, 0, [{ key: 'task/a', value: { id: 'a', title: 'Buy milk' } }, { key: 'done/2026-12-28/a', value: true }]);
  assert.equal(first.seq, 1);
  assert.equal(first.items.length, 2, 'what was sent comes back as it was kept');
  const seen = await save(laptop, 0, []);
  assert.deepEqual(seen.items.map((i) => i.key).sort(), ['done/2026-12-28/a', 'task/a']);
  assert.deepEqual((await save(laptop, seen.seq, [])).items, [], 'nothing new');

  // The laptop's clock is an hour slow, but its change is the later one.
  const later = await save(laptop, seen.seq, [{ key: 'task/a', gone: true }], -36e5);
  assert.equal(later.items[0].gone, true);
  assert.deepEqual((await save(phone, 1, [])).items.map(({ key, gone }) => [key, gone]), [['task/a', true]]);

  // An older change that arrives late loses, and the device is told what won.
  const late = await save(phone, later.seq, [{ key: 'task/a', value: { id: 'a', title: 'Old' }, at: Date.now() - 6e4 }]);
  assert.deepEqual(late.items.map(({ key, gone }) => [key, gone]), [['task/a', true]]);
  assert.ok((await save(phone, 0, [{ key: 'task/b', value: 1, at: Date.now() + DAY }])).items.find((i) => i.key === 'task/b').at <= Date.now(), 'nothing is from the future');
});

test('only things that belong to a day can be saved', async (t) => {
  const { browser, rows } = setUp(t);
  const b = browser();
  await b.signIn();
  const now = Date.now();
  const bad = [null, [], { since: -1, now, items: [] }, { since: 0, items: [] }, { since: 0, now, items: 'x' },
    ...[{ key: 'email/1', value: 1, at: now }, { key: 'task/', value: 1, at: now }, { key: 'task/a', at: now }, { key: 'task/a', value: 1 }, { key: 'task/a', value: 'x'.repeat(10001), at: now }, { key: `task/${'a'.repeat(200)}`, value: 1, at: now }].map((i) => ({ since: 0, now, items: [i] })),
    { since: 0, now, items: Array(2001).fill({ key: 'task/a', value: 1, at: now }) }];
  for (const body of bad) assert.equal((await b.post('/api/sync', body))[0], 400, JSON.stringify(body)?.slice(0, 80));
  assert.equal((await b.post('/api/sync', { since: 0, now, items: [], more: 'x'.repeat(600000) }))[0], 413);
  assert.equal(rows('SELECT * FROM items').length, 0);
  const quote = `it's "quoted"; DROP TABLE items; -- ₱ 🌅`;
  assert.equal((await b.post('/api/sync', { since: 0, now, items: [{ key: 'task/a', value: { title: quote }, at: now }, { key: 'changed/x', value: null, at: now }] }))[1].items.find((i) => i.key === 'task/a').value.title, quote);
  assert.ok((await b.post('/api/sync', { since: 0, now, items: [] }))[1].items.some((i) => i.key === 'changed/x' && i.value === null && !i.gone));
});

test('the city for the weather travels beside the day, so an Araw that does not know it is not confused', async (t) => {
  const { browser, env, rows } = setUp(t);
  const b = browser();
  await b.signIn();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const now = Date.now();
  const say = async (more) => (await b.post('/api/sync', { since: 0, now, items: [], ...more }));
  const manila = { name: 'Manila', lat: 14.6, lon: 121, at: now - 5 };
  assert.equal('city' in (await say())[1], false);
  assert.deepEqual((await say({ city: manila }))[1], { ...(await say())[1], items: [], city: manila });
  assert.deepEqual((await say({ city: { ...manila, name: 'Older', at: 0 } }))[1].city, manila, 'an older pick changes nothing');
  assert.deepEqual((await say({ since: 99 }))[1].city, manila, 'it is always in the answer');
  for (const city of [null, 'Manila', {}, { ...manila, lat: '14.6' }, { ...manila, lon: 181 }, { ...manila, at: undefined }, { ...manila, name: 'x'.repeat(101) }]) assert.equal((await say({ city }))[0], 400, JSON.stringify(city)?.slice(0, 60));
  for (const item of [{ value: 1 }, { gone: true }]) assert.equal((await say({ items: [{ key: 'setting/city', at: now, ...item }] }))[0], 400, 'and it is not one of the items');
  await say({ city: { ...manila, at: now, more: 'x', name: 'Cebu City' } });
  assert.deepEqual(JSON.parse(rows("SELECT value FROM items WHERE key = 'setting/city'")[0].value), { name: 'Cebu City', lat: 14.6, lon: 121 }, 'only the city is kept');
  await worker.scheduled({ scheduledTime: now + 400 * DAY }, env);
  assert.equal(rows("SELECT * FROM items WHERE key = 'setting/city'").length, 1, 'the clean-up leaves it');
});

test('the daily clean-up only takes what is over', async (t) => {
  const { browser, env, rows } = setUp(t);
  const b = browser();
  await b.signIn();
  const now = Date.now();
  const items = ['task/open', 'done/2026-01-01/open', 'done/2026-01-01/finished', 'plan/2026-01-01/open', 'answered/m', 'event/e', 'project/p'].map((key) => ({ key, value: 1, at: now }));
  await b.post('/api/sync', { since: 0, now, items: [...items, { key: 'task/finished', gone: true, at: now }] });
  await worker.scheduled({ scheduledTime: now + DAY }, env);
  assert.equal(rows('SELECT * FROM items').length, 8);
  await worker.scheduled({ scheduledTime: now + 40 * DAY }, env);
  assert.deepEqual(rows('SELECT key FROM items ORDER BY key').map((r) => r.key), ['answered/m', 'done/2026-01-01/open', 'event/e', 'project/p', 'task/finished', 'task/open']);
  await worker.scheduled({ scheduledTime: now + 100 * DAY }, env);
  assert.deepEqual(rows('SELECT key FROM items ORDER BY key').map((r) => r.key), ['done/2026-01-01/open', 'event/e', 'project/p', 'task/open']);
  assert.equal((await b.get('/api/me'))[1].in, false);
});

test('the daily clean-up ends finished tasks and old events on every device', async (t) => {
  const { browser, env } = setUp(t);
  const b = browser();
  await b.signIn();
  const now = Date.now();
  const date = (days) => new Date(now + days * DAY).toISOString().slice(0, 10);
  const items = [{ key: 'task/old', value: { id: 'old' } }, { key: `done/${date(0)}/old`, value: true }, { key: 'task/again', value: { id: 'again' }, at: now }, { key: `done/${date(-1)}/again`, value: true, at: now - DAY },
    { key: 'task/open', value: { id: 'open' } }, { key: 'event/past', value: { id: 'past', date: date(-80) } }, { key: 'event/new', value: { id: 'new', date: date(5) } }].map((i) => ({ at: now, ...i }));
  const [, { seq }] = await b.post('/api/sync', { since: 0, now, items });
  await worker.scheduled({ scheduledTime: now + 31 * DAY }, env);
  const [, heard] = await b.post('/api/sync', { since: seq, now, items: [] });
  assert.deepEqual(heard.items.map((i) => [i.key, i.gone]).sort(), [['event/past', true], ['task/old', true]]);
});

test('a Google key locked with another secret is forgotten', async (t) => {
  const { browser, env, google, rows } = setUp(t);
  const b = browser();
  await b.signIn();
  env.VAULT_KEY = randomBytes(32).toString('base64');
  assert.equal((await b.get('/api/google/pass'))[0], 409);
  assert.equal(rows('SELECT google FROM owners')[0].google, null);
  google.key = 'newer-key';
  await b.signIn();
  assert.equal((await b.get('/api/google/pass'))[1].value, 'pass-for-newer-key');
  env.VAULT_KEY = 'c2hvcnQ=';
  assert.equal((await b.get('/api/google/pass'))[0], 502, 'a secret that is only written wrong loses nothing');
  assert.notEqual(rows('SELECT google FROM owners')[0].google, null);
});

test('deleting says whether Google took its key back', async (t) => {
  const { browser, google } = setUp(t);
  const b = browser();
  await b.signIn();
  assert.equal((await b.post('/api/erase'))[1].google, true);
  await b.signIn();
  google.down = true;
  assert.equal((await b.post('/api/erase'))[1].google, false);
});

test('a locked key opens only with its own secret and owner', async () => {
  const [one, two] = [randomBytes(32).toString('base64'), randomBytes(32).toString('base64')];
  const sealed = await seal(one, 'me', 'key');
  assert.equal(await unseal(one, 'me', sealed), 'key');
  assert.notEqual(await seal(one, 'me', 'key'), sealed);
  await assert.rejects(unseal(two, 'me', sealed));
  await assert.rejects(unseal(one, 'you', sealed));
  await assert.rejects(seal('c2hvcnQ=', 'me', 'key'), /32 bytes/);
});

/* ---------- merging in the browser ---------- */

const day = (more, date = '2026-12-28') => ({ date, done: {}, answered: {}, plan: {}, tasks: [], events: [], changed: {}, projects: {}, ...more });
const task = (id, made = 1) => ({ id, title: id, made });
const settled = (items) => Object.fromEntries(Object.entries(items).filter(([, i]) => !i.gone).map(([k, i]) => [k, { ...i, sent: true }]));

test('a day survives being taken apart and put together', () => {
  const full = day({ tasks: [task('a', 1), task('mail-b', 2)], done: { a: true }, plan: { 'mail-b': 600 }, answered: { m: true }, events: [{ id: 'own-1', title: 'x', pending: true }], projects: { p: { next: 'Ship it' } }, changed: { z: null } });
  const items = note({}, full, 5);
  assert.equal(unsent(items).length, 8);
  assert.deepEqual(together(items, full.date), full);
  assert.ok(sameDay(together(items, full.date), full));
  assert.deepEqual(unsent(note(settled(items), full, 9)), [], 'nothing changed, nothing to send');
  assert.deepEqual(unsent(note(settled(items), day({ ...full, tasks: [task('a', 1)], plan: {} }), 9)), [{ key: 'task/mail-b', gone: true, at: 9 }, { key: 'plan/2026-12-28/mail-b', gone: true, at: 9 }]);
});

test('a phone left on yesterday does not undo what the laptop did today', () => {
  const start = settled(note({}, day({ tasks: [task('a'), task('b', 2)], done: { a: true }, plan: { b: 600 } }), 1));
  const laptop = settled(note(start, day({ tasks: [task('b', 2)], plan: { b: 700 } }, '2026-12-29'), 10));
  // The phone wakes up: the new day has no plan or ticks yet, and task a is over.
  const phone = note(start, day({ tasks: [task('b', 2)] }, '2026-12-29'), 20);
  assert.deepEqual(unsent(phone), [], 'a day that ends deletes nothing');
  const met = take(phone, [], Object.entries(laptop).map(([key, { value, at }]) => ({ key, value, at })));
  assert.deepEqual(together(met, '2026-12-29').plan, { b: 700 });
  assert.deepEqual(together(met, '2026-12-29').tasks.map((t) => t.id), ['b']);
});

test('events long over are put away, not deleted', () => {
  const party = { id: 'own-p', title: 'Party', date: '2026-10-01', start: 600, end: 660 };
  const items = settled(note({}, day({ events: [party] }, '2026-10-01'), 1));
  assert.deepEqual(unsent(note(items, day({}, '2026-12-28'), 9)), []);
  assert.deepEqual(together(items, '2026-12-28').events, []);
  assert.equal(together(items, '2026-11-01').events.length, 1);
  assert.equal(unsent(note(items, day({}, '2026-10-05'), 9)).length, 1, 'one you delete yourself is');
});

test('one thing that is too long does not hold up the rest', () => {
  const items = note({}, day({ tasks: [task('a'), { ...task('b', 2), title: 'x'.repeat(10001) }] }), 1);
  assert.deepEqual(batch(unsent(items)).map((i) => i.key), ['task/a']);
  const many = Array.from({ length: 200 }, (_, i) => ({ key: `task/${i}`, value: { title: 'x'.repeat(5000) }, at: 1 }));
  assert.ok(batch(many).length > 50 && JSON.stringify(batch(many)).length < 450000, 'one message never gets too big');
});

test('a task ticked off yesterday is over, unless it was added again', () => {
  const items = { 'task/a': { value: task('a'), at: 1 }, 'done/2026-12-28/a': { value: true, at: 2 } };
  assert.equal(together(items, '2026-12-28').tasks.length, 1, 'still there on the day itself');
  assert.equal(together(items, '2026-12-29').tasks.length, 0);
  assert.equal(together({ ...items, 'task/a': { value: task('a'), at: 3 } }, '2026-12-29').tasks.length, 1);
  assert.equal(together({ ...items, 'task/a': { value: task('a'), at: 2 } }, '2026-12-29').tasks.length, 0, 'added and ticked in the same moment');
});

test('a change made while an answer is on its way is kept', () => {
  const before = note({}, day({ tasks: [task('a')] }), 1);
  const sent = unsent(before);
  const during = note(before, day({ tasks: [{ ...task('a'), title: 'renamed' }, task('b', 2)] }), 2);
  const after = take(during, sent, [{ key: 'task/a', value: task('a'), at: 1 }, { key: 'task/c', value: task('c', 3), at: 1 }], true);
  assert.deepEqual(together(after, '2026-12-28').tasks.map((t) => t.title), ['renamed', 'b', 'c']);
  assert.deepEqual(unsent(after).map((i) => i.key).sort(), ['task/a', 'task/b']);
});

test('reading everything drops what was deleted long ago, and an emptied server is filled again', () => {
  const old = settled(note({}, day({ tasks: [task('a'), task('b', 2)] }), 1));
  assert.deepEqual(Object.keys(take(old, [], [{ key: 'task/b', value: task('b', 2), at: 1 }], true)), ['task/b']);
  assert.equal(unsent(again(old)).length, 2);
});
