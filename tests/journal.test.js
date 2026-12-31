// The journal on several devices, saving to the real server code.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { merged, openJournal } from '../public/js/journal.js';
import { openShelf } from '../public/js/shelf.js';
import worker from '../server/worker.js';
import { DAY, HOME, setUp } from './stand-in.js';
import { pretendIndexedDB } from './stand-in-shelf.js';

const START = new Date(2026, 11, 28, 18).getTime();
async function world(t) {
  const all = setUp(t);
  t.mock.timers.enable({ apis: ['Date'], now: START });
  const net = { down: false, lost: false };
  async function device({ signIn = true } = {}) {
    const web = all.browser();
    if (signIn) await web.signIn();
    const db = pretendIndexedDB();
    const heard = [];
    const open = async () => openJournal({ shelf: await openShelf({ indexedDB: db, Channel: null }), hear: (keys) => heard.push(...keys) });
    const self = {
      web, db, heard, book: await open(),
      async ask(body) {
        if (net.down) throw new TypeError('Failed to fetch');
        const [status, answer] = await web.post('/api/journal', body);
        if (net.lost) throw new TypeError('The connection was lost');
        if (status !== 200) throw Object.assign(new Error(answer.error), { status });
        return answer;
      },
      sync: () => self.book.exchange(self.ask),
      reload: async () => { self.book = await open(); },
      text: (date = '2026-12-28') => self.book.get(`entry/${date}`)?.text,
      write: (text, date = '2026-12-28', more) => self.book.put(`entry/${date}`, { ...self.book.get(`entry/${date}`), text, ...more }),
    };
    return self;
  }
  return { ...all, net, device, later: (ms) => t.mock.timers.setTime(Date.now() + ms) };
}
async function pair(t) {
  const w = await world(t);
  return { ...w, laptop: await w.device(), phone: await w.device() };
}

test('a page written on one device is on the other, and still there after a reload', async (t) => {
  const { laptop, phone, later } = await pair(t);
  assert.equal(await laptop.write('Ang saya ngayon! 日本 🌅'), true);
  await laptop.sync();
  await phone.sync();
  assert.equal(phone.text(), 'Ang saya ngayon! 日本 🌅');
  assert.deepEqual([laptop.book.waiting, phone.book.waiting, phone.heard], [0, 0, ['entry/2026-12-28']]);
  later(5000);
  await phone.write('Changed on the phone');
  await phone.reload(); // before it was sent
  assert.equal(phone.book.waiting, 1);
  await phone.sync();
  await laptop.sync();
  assert.equal(laptop.text(), 'Changed on the phone');
  await laptop.book.put('entry/2026-12-28', undefined);
  await laptop.sync();
  await phone.sync();
  assert.deepEqual([phone.text(), phone.book.all('entry')], [undefined, []], 'emptying a page reaches the other device too');
});

test('when two devices write on the same page, the words of both stay', async (t) => {
  const { laptop, phone, net, later } = await pair(t);
  await laptop.write('Started this morning.');
  await laptop.sync();
  await phone.sync();
  net.down = true;
  await phone.write('Started this morning. Then the beach, offline.');
  await assert.rejects(phone.sync());
  net.down = false;
  later(1000);
  await laptop.write('Started this morning. Then a long exam.');
  await laptop.sync();
  await phone.sync();
  const both = phone.book.get('entry/2026-12-28');
  assert.equal(both.text, 'Started this morning. Then the beach, offline.');
  assert.deepEqual(both.also.map((x) => x.text), ['Started this morning. Then a long exam.']);
  await laptop.sync();
  assert.deepEqual(laptop.book.get('entry/2026-12-28'), both, 'and both devices show the same');
  // Done with the other version.
  await laptop.book.put('entry/2026-12-28', { text: both.text });
  await laptop.sync();
  await phone.sync();
  assert.deepEqual(phone.book.get('entry/2026-12-28'), { text: both.text });
  assert.deepEqual([laptop.book.waiting, phone.book.waiting], [0, 0]);
});

test('different parts of a page changed on two devices are both kept', () => {
  const item = (value, at = 1) => ({ value, at });
  const was = { text: 'Hi', mood: 3, habits: { a: true, b: true } };
  const put = (mine, theirs, at = 5) => merged('entry/2026-12-28', was, item(mine, at), item(theirs, 3));
  assert.deepEqual(put({ ...was, mood: 5 }, { ...was, text: 'Hi there' }), { text: 'Hi there', mood: 5, habits: { a: true, b: true } });
  assert.deepEqual(put({ ...was, habits: { b: true, c: true } }, { ...was, habits: { a: true, b: true, d: true } }).habits, { b: true, c: true, d: true });
  assert.equal(put({ ...was, mood: 5 }, { ...was, mood: 1 }).mood, 5, 'the newest mood');
  assert.equal(put({ ...was, mood: 5 }, { ...was, mood: 1 }, 2).mood, 1);
  assert.deepEqual(put({ ...was, text: 'Hi there' }, { ...was, text: 'Hi there, you' }).also, undefined, 'one is only the longer one');
  assert.deepEqual(merged('entry/x', was, { gone: true, at: 9 }, item({ text: 'Hi, more' }, 3)), { text: 'Hi, more' }, 'emptying it here does not take that away');
  assert.equal(merged('entry/x', was, { gone: true, at: 9 }, item(was, 3)), undefined);
  // The same day, remembered on two devices.
  const day = merged('day/2026-12-28', { done: { a: { title: 'A' } } },
    item({ done: { a: { title: 'A' }, b: { title: 'B' } }, events: [{ id: 'x', start: 60 }] }),
    item({ done: { c: { title: 'C' } }, plan: { d: { start: 600 } }, events: [{ id: 'y', start: 30 }], weather: { high: 31 } }));
  assert.deepEqual([Object.keys(day.done).sort(), day.plan, day.events.map((e) => e.id), day.weather.high], [['b', 'c'], { d: { start: 600 } }, ['y', 'x'], 31]);
  const settled = merged('day/2026-12-28', {}, item({ events: [{ id: 'x' }], done: { a: {} } }), item({ events: [{ id: 'y' }], settled: true }));
  assert.deepEqual([settled.events, settled.settled, settled.done], [[{ id: 'y' }], true, { a: {} }]);
});

test('of two devices, the one that saw a to-do ticked off first is right about the time', () => {
  const day = (at) => ({ value: { done: { gym: { title: 'Gym', minutes: 30, at } } }, at: 5 });
  for (const [a, b] of [[840, 1200], [1200, 840], [840, undefined]]) assert.equal(merged('day/2026-12-28', undefined, day(a), day(b)).done.gym.at, 840);
});

test('a photo and its locked copy are one photo, and every device picks the same copy', () => {
  const [open, locked, other] = [{ id: 'bbbb', w: 4, h: 3 }, { id: 'aaaa', w: 4, h: 3, key: 'k', first: 'bbbb' }, { id: 'cccc', w: 4, h: 3 }];
  const both = (a, b) => merged('entry/2026-12-28', undefined, { value: a, at: 2 }, { value: b, at: 1 });
  assert.deepEqual([both({ photo: open }, { photo: locked }), both({ photo: locked }, { photo: open })], [{ photo: locked }, { photo: locked }]);
  const also = [{ id: 'photo-bbbb', photo: open, at: 1 }];
  assert.deepEqual(both({ photo: locked }, { photo: other, also }), { photo: locked, also: [{ id: 'photo-cccc', photo: other, at: 1 }] }, 'and it never shows twice');
});

test('an answer that never arrives does not make a second version', async (t) => {
  const { laptop, phone, net, rows } = await pair(t);
  await laptop.write('First words');
  net.lost = true;
  await assert.rejects(laptop.sync());
  assert.equal(rows('SELECT * FROM pages').length, 1, 'the server has it');
  await laptop.write('Something else entirely');
  net.lost = false;
  await laptop.sync();
  await phone.sync();
  assert.deepEqual(phone.book.get('entry/2026-12-28'), { text: 'Something else entirely' });
});

test('what is typed while a message is on its way is not lost', async (t) => {
  const { laptop, phone } = await pair(t);
  await laptop.write('One');
  let typed = 'One two';
  laptop.book.onFlush(() => { if (typed) laptop.write(typed); });
  await laptop.book.exchange(async (body) => { const answer = await laptop.ask(body); typed = 'One two three'; return answer; });
  typed = '';
  await laptop.sync();
  await phone.sync();
  assert.deepEqual(phone.book.get('entry/2026-12-28'), { text: 'One two three' });
});

test('nothing in the database can be read, or moved to another day', async (t) => {
  const { laptop, phone, env, rows } = await pair(t);
  await laptop.write('A secret about Bea', '2026-12-27');
  await laptop.write('Another day', '2026-12-28');
  await laptop.book.put('day/2026-12-28', { done: { a: { title: 'Buy Bea a present', minutes: 30 } } });
  await laptop.sync();
  const all = JSON.stringify(rows('SELECT * FROM pages'));
  for (const word of ['secret', 'Bea', 'Another', 'present', 'text', 'done']) assert.ok(!all.includes(word), word);
  assert.equal(rows('SELECT key FROM pages').length, 3);
  // Someone with the database puts one page in the place of another. It doesn't open there.
  env.DB.raw.exec("UPDATE pages SET value = (SELECT value FROM pages WHERE key = 'entry/2026-12-27') WHERE key = 'entry/2026-12-28'");
  await assert.rejects(phone.sync(), /can't be opened/);
  assert.equal(phone.text(), undefined);
  const secret = env.VAULT_KEY;
  env.VAULT_KEY = randomBytes(32).toString('base64');
  await assert.rejects(phone.sync(), /can't be opened/, 'nor with another key');
  env.VAULT_KEY = secret;
  assert.equal(laptop.text(), 'Another day', 'the device still has its own copy');
});

test('the daily clean-up never touches the journal', async (t) => {
  const { laptop, device, env } = await pair(t);
  await laptop.write('Kept forever');
  await laptop.book.put('day/2026-12-28', { done: { a: { title: 'Essay' } } });
  await laptop.sync();
  for (let day = 1; day <= 800; day += 1) await worker.scheduled({ scheduledTime: START + day * DAY }, env);
  t.mock.timers.setTime(START + 800 * DAY);
  const fresh = await device();
  await fresh.sync();
  assert.deepEqual([fresh.text(), fresh.book.get('day/2026-12-28')], ['Kept forever', { done: { a: { title: 'Essay' } } }]);
});

test('years of pages reach a new device in small parts', async (t) => {
  const { laptop, phone } = await pair(t);
  const dates = Array.from({ length: 700 }, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10));
  await Promise.all(dates.map((date, i) => laptop.write(i % 50 ? `Page ${i}` : `Long page ${i} ${'ñ'.repeat(90000)}`, date)));
  let messages = 0;
  await laptop.book.exchange((body) => { messages++; assert.ok(JSON.stringify(body).length < 700000); return laptop.ask(body); });
  assert.equal(laptop.book.waiting, 0);
  const sent = messages;
  messages = 0;
  await phone.book.exchange(async (body) => { messages++; const answer = await phone.ask(body); assert.ok(JSON.stringify(answer).length < 900000); return answer; });
  assert.deepEqual([phone.book.all('entry').length, phone.text(dates[699]), phone.text(dates[50]).length], [700, 'Page 699', laptop.text(dates[50]).length]);
  assert.ok(messages < 50 && sent < 60, `${sent} sent, ${messages} read`);
  assert.equal(phone.book.behind(await phone.ask({ after: [0, ''], items: [], now: Date.now() }).then((a) => a.seq)), false, 'and then there is nothing to ask for');
});

test('deleting everything online leaves the journal here, and signing in again sends it', async (t) => {
  const { laptop, rows } = await pair(t);
  await laptop.write('Still mine');
  await laptop.sync();
  await laptop.web.post('/api/erase');
  assert.equal(rows('SELECT * FROM pages').length, 0);
  await assert.rejects(laptop.sync(), { status: 401 });
  await laptop.web.signIn();
  await laptop.sync();
  assert.deepEqual([laptop.text(), rows('SELECT key FROM pages').length, laptop.book.waiting], ['Still mine', 1, 0]);
  await laptop.book.clear();
  await laptop.reload();
  assert.deepEqual([laptop.book.all('entry'), laptop.book.online], [[], false]);
  await laptop.sync();
  assert.equal(laptop.text(), 'Still mine', 'signed in again after signing out, all of it comes back');
});

test('a page that was deleted after an answer got lost does not come back', async (t) => {
  const { laptop, phone, net } = await pair(t);
  await laptop.sync();
  await laptop.write('I regret this');
  net.lost = true;
  await assert.rejects(laptop.sync());
  await laptop.reload(); // it no longer knows that this was sent
  await laptop.book.put('entry/2026-12-28', undefined);
  net.lost = false;
  await laptop.sync();
  await phone.sync();
  assert.deepEqual([laptop.text(), phone.text(), laptop.book.waiting], [undefined, undefined, 0]);
});

test('a device that missed the deletion of everything online starts over before it sends anything', async (t) => {
  const { laptop, phone, rows } = await pair(t);
  await laptop.write('One');
  await laptop.sync();
  await phone.sync();
  const { era } = (await laptop.web.post('/api/journal', { after: [0, ''], items: [], now: 1 }))[1];
  const page = (base) => ({ key: 'entry/2026-12-27', value: '{"text":"Two"}', at: 1, base });
  const [, refused] = await laptop.web.post('/api/journal', { era: 'before', after: [0, ''], items: [page(0)], now: 1 });
  assert.deepEqual([refused.era, rows("SELECT * FROM pages WHERE key = 'entry/2026-12-27'").length], [era, 0], 'it only hears that it has to start over');
  await laptop.web.post('/api/journal', { era, after: [0, ''], items: [page(0)], now: 1 });
  assert.equal(rows("SELECT * FROM pages WHERE key = 'entry/2026-12-27'").length, 1);
});

test('the server refuses what is not a page', async (t) => {
  const { laptop, browser } = await pair(t);
  const good = { key: 'entry/2026-12-28', value: '{}', at: 1, base: 0 };
  const send = (items, more) => laptop.web.post('/api/journal', { after: [0, ''], items, now: 1, ...more }).then(([status]) => status);
  assert.equal(await send([good]), 200);
  for (const bad of [{ ...good, key: 'entry/today' }, { ...good, key: 'google/2026-12-28' }, { ...good, value: { text: 'x' } }, { ...good, at: 'x' }, { ...good, base: 0.5 }, { ...good, value: 'x'.repeat(200001) }]) assert.equal(await send([bad]), 400, JSON.stringify(bad).slice(0, 80));
  assert.equal(await send([good, good]), 400, 'the same page twice');
  assert.equal(await send(Array.from({ length: 61 }, (_, i) => ({ ...good, key: `habit/${i}` }))), 400);
  assert.equal(await send([], { after: ['x', ''] }), 400);
  assert.equal(await send([], { after: null }), 400);
  assert.equal(await send([], { era: 5 }), 400);
  assert.equal((await laptop.web.post('/api/journal', null))[0], 400);
  assert.equal((await browser().post('/api/journal', { after: [0, ''], items: [], now: 1 }))[0], 401);
  assert.equal((await laptop.web.send('/api/journal', { method: 'POST', body: '{}', headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await laptop.web.send('/api/journal', { method: 'POST', body: '{', headers: { origin: HOME } })).status, 400);
});

test('what found no room before reaches the other tab later, and is cleared with the rest', async () => {
  const db = pretendIndexedDB();
  const tabs = [];
  class Channel { constructor() { this.hear = []; tabs.push(this); } addEventListener(_, run) { this.hear.push(run); } postMessage(data) { for (const tab of tabs) if (tab !== this) for (const run of tab.hear) run({ data: structuredClone(data) }); } close() {} }
  const [one, two] = [await openShelf({ indexedDB: db, Channel }), await openShelf({ indexedDB: db, Channel })];
  await one.use('pages');
  await two.use('pages');
  db.full = true;
  await assert.rejects(one.put('pages', [['entry/2026-12-28', 'A long evening']]));
  assert.equal(two.table('pages').size, 0);
  db.full = false;
  await one.retry();
  assert.equal(two.table('pages').get('entry/2026-12-28'), 'A long evening');
  db.full = true;
  await assert.rejects(one.put('pages', [['entry/2026-12-27', 'Another']]));
  db.full = false;
  await one.clear('pages');
  await one.retry();
  assert.deepEqual([one.table('pages').size, db.tables.get('pages').size], [0, 0]);
});

test('the lists of pages are up to date after every sort of change', async () => {
  const db = pretendIndexedDB();
  const shelf = await openShelf({ indexedDB: db, Channel: null });
  const book = await openJournal({ shelf });
  const dates = () => book.all('entry').map(([date]) => date);
  assert.deepEqual(dates(), []);
  await book.put('entry/2026-12-28', { text: 'b' });
  assert.deepEqual(dates(), ['2026-12-28']);
  await book.putAll([['entry/2026-12-27', { text: 'a' }], ['entry/2026-12-29', { text: 'c' }]]);
  assert.deepEqual(dates(), ['2026-12-27', '2026-12-28', '2026-12-29']);
  await book.put('entry/2026-12-28', undefined);
  assert.deepEqual(dates(), ['2026-12-27', '2026-12-29']);
  await book.exchange(async () => ({ era: 'e', seq: 1, after: [1, 'entry/2026-12-26'], more: false, items: [{ key: 'entry/2026-12-26', value: '{"text":"from the phone"}', at: 1, seq: 1 }] }));
  assert.deepEqual(dates(), ['2026-12-26', '2026-12-27', '2026-12-29']);
  await book.clear();
  assert.deepEqual(dates(), []);
});
