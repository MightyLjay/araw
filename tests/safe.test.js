// The lock on the journal, on several devices that save to the real server code.
import assert from 'node:assert/strict';
import test from 'node:test';
import { asFile, changesFrom, readFile } from '../public/js/backup.js';
import { openJournal } from '../public/js/journal.js';
import { openPhotos } from '../public/js/photos.js';
import { createSafe, SHUT } from '../public/js/safe.js';
import { openShelf } from '../public/js/shelf.js';
import { DAY, HOME, setUp } from './stand-in.js';
import { pretendIndexedDB } from './stand-in-shelf.js';

const [MON, SUN, SAT] = ['2026-12-28', '2026-12-27', '2026-12-26'];
const PASS = 'four green mangoes singing';
const picture = (text) => new TextEncoder().encode(`RIFF ${text}`).buffer;
const read = (bytes) => bytes && new TextDecoder().decode(bytes).slice(5);
const ours = { 'sec-fetch-site': 'same-origin', origin: HOME };

async function world(t) {
  const all = setUp(t);
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 28, 18).getTime() });
  async function device() {
    const web = all.browser();
    await web.signIn();
    const db = pretendIndexedDB();
    const call = async (method, path, body) => {
      const answer = await web.send(path, { method, body, headers: ours });
      if (!answer.ok) throw Object.assign(new Error((await answer.json()).error), { status: answer.status });
      return answer;
    };
    const self = {
      web, db, drawn: 0,
      async open() {
        self.shelf = await openShelf({ indexedDB: db, Channel: null });
        self.safe = null;
        self.book = await openJournal({ shelf: self.shelf, hear(keys) { self.safe?.heard(keys); } });
        self.photos = await openPhotos({ shelf: self.shelf, book: self.book, signedIn: () => true, net: {
          list: async () => (await call('GET', '/api/photos')).json(), get: async (id) => (await call('GET', `/api/photo?id=${id}`)).arrayBuffer(),
          put: (id, bytes) => call('PUT', `/api/photo?id=${id}`, bytes), drop: (ids) => call('POST', '/api/photos/drop', JSON.stringify({ ids })),
        } });
        self.safe = createSafe({ book: self.book, photos: self.photos, rounds: 1000, changed: () => { self.drawn++; } });
      },
      async sync() {
        await self.safe.idle();
        await self.book.exchange(async (body) => (await web.post('/api/journal', body))[1]);
        await self.photos.exchange((await web.get('/api/photos'))[1].era);
        await self.safe.idle();
      },
      get: (date = MON) => self.safe.get(`entry/${date}`),
      put: (page, date = MON) => self.safe.put(`entry/${date}`, page),
      async add(text, date = MON) { const { photo } = await self.photos.add({ bytes: picture(text), w: 4, h: 3 }); await self.put({ ...self.get(date), photo }, date); return photo.id; },
      see: async (date = MON) => { const { photo } = self.get(date) ?? {}; return photo && read(await self.photos.open(photo)); },
      raw: () => JSON.stringify([...db.tables.get('pages')]),
    };
    await self.open();
    return self;
  }
  return { ...all, laptop: await device(), phone: await device(), device, later: (ms) => t.mock.timers.setTime(Date.now() + ms), online: () => all.rows('SELECT id FROM photos').map((r) => r.id).sort() };
}
const settled = async (...devices) => { for (let i = 0; i < 3; i++) for (const d of devices) await d.sync(); };

test('with a lock, nothing you wrote is readable without the passphrase', async (t) => {
  const { laptop } = await world(t);
  await laptop.put({ text: 'Tahimik na araw', mood: 4, habits: { read: true } });
  await laptop.put({ habits: { read: true } }, SUN);
  assert.equal(await laptop.safe.turnOn(PASS), true);
  assert.deepEqual([laptop.get().text, laptop.safe.shut, laptop.safe.on], ['Tahimik na araw', false, true], 'it stays open here');
  await laptop.put({ ...laptop.get(), text: 'Tahimik na gabi' });
  assert.ok(!/Tahimik|"mood"|"habits"|mangoes/.test(laptop.raw()));
  await laptop.open();
  assert.deepEqual([laptop.get(), laptop.safe.shut, laptop.safe.closed, laptop.safe.all('entry')], [SHUT, true, 2, []]);
  assert.deepEqual([MON, SUN, SAT].map(laptop.safe.written), [true, false, false], 'only whether a page was written on is known');
  assert.equal(await laptop.safe.open('four green mangoes'), false);
  assert.equal(laptop.get(), SHUT);
  assert.equal(await laptop.safe.open(`  four green  mangoes singing `), true, 'spaces too many are forgiven');
  assert.deepEqual([laptop.get(), laptop.get(SUN), laptop.safe.closed], [{ text: 'Tahimik na gabi', mood: 4, habits: { read: true } }, { habits: { read: true } }, 0]);
  await laptop.safe.close();
  assert.deepEqual([laptop.get(), laptop.safe.shut], [SHUT, true]);
});

test('another device needs the passphrase too, and what either writes reaches the other', async (t) => {
  const { laptop, phone, rows } = await world(t);
  await laptop.put({ text: 'Before the lock' });
  await settled(laptop, phone);
  assert.equal(phone.get().text, 'Before the lock');
  await laptop.safe.turnOn(PASS);
  await settled(laptop, phone);
  assert.deepEqual([phone.get(), phone.safe.shut], [SHUT, true]);
  assert.ok(!phone.raw().includes('Before the lock'));
  assert.equal(await phone.safe.open(PASS), true);
  await phone.put({ ...phone.get(), text: 'Before the lock, and after' });
  await settled(phone, laptop);
  assert.equal(laptop.get().text, 'Before the lock, and after');
  assert.ok(laptop.drawn > 0);
  assert.equal(rows("SELECT key FROM pages WHERE key = 'lock'").length, 1);
});

test('what was written on a device that did not know of the lock waits there, and is not lost', async (t) => {
  const { laptop, phone } = await world(t);
  await laptop.put({ text: 'Morning' });
  await settled(laptop, phone);
  await laptop.safe.turnOn(PASS);
  await laptop.put({ text: 'Morning, on the laptop', mood: 5 });
  await laptop.sync();
  await phone.put({ text: 'Something else, on the phone' });
  await phone.put({ text: 'A new page' }, SAT);
  await phone.sync();
  assert.deepEqual([phone.get(), phone.get(SAT)], [SHUT, SHUT]);
  await phone.put({ text: 'Typed while it closed' }, SUN);
  assert.equal(await phone.safe.open(PASS), true);
  await settled(phone, laptop, phone);
  for (const d of [laptop, phone]) {
    const page = d.get();
    assert.deepEqual([page.text, ...page.also.map((x) => x.text)].sort(), ['Morning, on the laptop', 'Something else, on the phone']);
    assert.deepEqual([page.mood, d.get(SAT).text, d.get(SUN).text], [5, 'A new page', 'Typed while it closed']);
    assert.ok(!/on the phone|A new page|Typed while/.test(d.raw()), 'and all of it is locked now');
  }
});

test('two open devices that change the same page keep both, also when a closed one was in between', async (t) => {
  const { laptop, phone, device } = await world(t);
  await laptop.put({ text: 'Start', habits: { read: true } });
  await laptop.safe.turnOn(PASS);
  await settled(laptop, phone);
  await phone.safe.open(PASS);
  const tablet = await device();
  await tablet.sync();
  await laptop.put({ ...laptop.get(), text: 'Start, laptop' });
  await phone.put({ ...phone.get(), text: 'Start, phone', habits: { read: true, walk: true } });
  await settled(laptop, tablet, phone, tablet, laptop);
  assert.equal(tablet.get(), SHUT);
  for (const d of [laptop, phone]) {
    const page = d.get();
    assert.deepEqual([page.text, ...page.also.map((x) => x.text)].sort(), ['Start, laptop', 'Start, phone']);
    assert.deepEqual(page.habits, { read: true, walk: true });
  }
  await tablet.safe.open(PASS);
  assert.equal(tablet.get().also.length, 1);
  await settled(laptop, phone, tablet);
  assert.deepEqual([laptop, phone, tablet].map((d) => d.book.waiting), [0, 0, 0], 'they come to rest');
});

test('photos are locked with the pages, and the open ones are deleted everywhere', async (t) => {
  const { laptop, phone, online } = await world(t);
  const first = await laptop.add('beach');
  await settled(laptop, phone);
  assert.equal(await phone.see(), 'beach');
  await laptop.safe.turnOn(PASS);
  const { id } = laptop.get().photo;
  assert.notEqual(id, first);
  await laptop.sync();
  assert.deepEqual(online(), [id], 'the open one is gone at once');
  assert.equal(await laptop.shelf.one('photos', first), undefined);
  assert.ok(!new TextDecoder().decode((await laptop.shelf.one('photos', id)).bytes).includes('beach'));
  assert.ok(laptop.raw().includes(id), 'which photo it has is not locked, so it is never deleted by mistake');
  await phone.sync();
  await phone.photos.tidy();
  await phone.safe.open(PASS);
  assert.equal(await phone.see(), 'beach');
  const later = await phone.add('new', SUN);
  await settled(phone, laptop);
  assert.equal(await laptop.see(SUN), 'new');
  // Both take part in opening them again, and still there is only one of each.
  await laptop.safe.turnOff();
  await settled(laptop, phone);
  assert.deepEqual([laptop.get().photo, laptop.get().also, await laptop.see(), await phone.see(SUN)], [{ id: first, w: 4, h: 3 }, undefined, 'beach', 'new']);
  assert.deepEqual([online().length, online().includes(first), online().includes(id), online().includes(later)], [2, true, false, false]);
  assert.ok(!laptop.raw().includes('"locked"') && !phone.raw().includes('"locked"'));
});

test('devices that are both open lock a photo as one and the same', async (t) => {
  const { laptop, phone, online } = await world(t);
  await laptop.add('beach');
  await laptop.safe.turnOn(PASS);
  await settled(laptop, phone);
  await phone.safe.open(PASS);
  await laptop.safe.turnOff();
  await phone.book.exchange(async (body) => (await phone.web.post('/api/journal', body))[1]);
  await phone.safe.turnOff();
  await settled(laptop, phone);
  assert.deepEqual([online().length, laptop.get().also, phone.get().also, await phone.see()], [1, undefined, undefined, 'beach']);
});

test('taking the lock away opens every page, and a new one can be set after that', async (t) => {
  const { laptop, phone } = await world(t);
  await laptop.put({ text: 'One' });
  await laptop.safe.turnOn(PASS);
  await settled(laptop, phone);
  assert.match(await phone.safe.turnOff(), /Open your journal first/);
  assert.equal(await laptop.safe.turnOff(), undefined);
  await settled(laptop, phone);
  assert.deepEqual([phone.get(), phone.safe.on, phone.safe.closed], [{ text: 'One' }, false, 0]);
  await phone.safe.turnOn('another set of words');
  await settled(phone, laptop);
  assert.equal(laptop.get(), SHUT);
  assert.equal(await laptop.safe.open(PASS), true, 'the old one still opens what was locked with it');
  assert.equal(laptop.get(), SHUT);
  assert.equal(await laptop.safe.open('another set of words'), true);
  assert.equal(laptop.get().text, 'One');
});

test('a new passphrase replaces the old one, without locking the pages again', async (t) => {
  const { laptop, phone } = await world(t);
  await laptop.put({ text: 'One' });
  await laptop.safe.turnOn(PASS);
  const before = laptop.book.get(`entry/${MON}`);
  assert.match(await laptop.safe.change('wrong wrong wrong', 'five blue boats at noon'), /isn't the passphrase/);
  assert.equal(await laptop.safe.change(PASS, 'five blue boats at noon'), undefined);
  assert.equal(laptop.book.get(`entry/${MON}`), before);
  await settled(laptop, phone);
  assert.equal(await phone.safe.open(PASS), false);
  assert.equal(await phone.safe.open('five blue boats at noon'), true);
  assert.equal(phone.get().text, 'One');
});

test('after a forgotten passphrase, only what is locked is deleted', async (t) => {
  const { laptop, phone, later, online } = await world(t);
  await laptop.put({ text: 'Locked for good' });
  await laptop.add('gone', SUN);
  await laptop.book.put(`day/${MON}`, { done: {} });
  await laptop.safe.turnOn(PASS);
  await settled(laptop, phone);
  await laptop.open();
  await laptop.put({ text: 'Never was locked' }, SAT);
  assert.equal(await laptop.safe.forget(), true);
  assert.deepEqual([laptop.get(), laptop.get(SUN), laptop.get(SAT), laptop.safe.on], [undefined, undefined, { text: 'Never was locked' }, false]);
  assert.deepEqual(laptop.book.get(`day/${MON}`), { done: {} });
  await laptop.put({ text: 'A new start' });
  await settled(laptop, phone);
  assert.equal(phone.get().text, 'A new start');
  later(DAY + 60000);
  await laptop.sync();
  assert.deepEqual(online(), []);
});

test('nothing is locked with a key that could not be saved', async (t) => {
  const { laptop } = await world(t);
  await laptop.put({ text: 'Safe' });
  laptop.db.full = true;
  assert.equal(await laptop.safe.turnOn(PASS), false);
  assert.deepEqual([laptop.get(), laptop.safe.on], [{ text: 'Safe' }, false]);
  laptop.db.full = false;
  await laptop.open();
  assert.deepEqual([laptop.get(), laptop.safe.on], [{ text: 'Safe' }, false]);
});

test('a photo stays when its locked copy finds no room', async (t) => {
  const { laptop } = await world(t);
  const first = await laptop.add('beach');
  const put = laptop.shelf.put;
  laptop.shelf.put = (table, changes) => (table === 'photos' && changes[0][1] ? Promise.reject(new Error('full')) : put(table, changes));
  await laptop.safe.turnOn(PASS);
  assert.deepEqual([laptop.get().photo.id, await laptop.see()], [first, 'beach']);
  laptop.shelf.put = put;
  await laptop.safe.relock();
  assert.notEqual(laptop.get().photo.id, first, 'it is locked the next time');
  assert.equal(await laptop.see(), 'beach');
});

test('quick changes are saved in order, and nothing comes back after everything was cleared', async (t) => {
  const { laptop } = await world(t);
  await laptop.safe.turnOn(PASS);
  const all = ['a', 'ab', 'abc', 'abcd'].map((text) => laptop.put({ text }));
  assert.equal(laptop.get().text, 'abcd', 'it shows right away');
  assert.deepEqual(laptop.safe.all('entry'), [[MON, { text: 'abcd' }]]);
  assert.deepEqual(await Promise.all(all), [true, true, true, true]);
  await laptop.open();
  await laptop.safe.open(PASS);
  assert.equal(laptop.get().text, 'abcd');
  const last = laptop.put({ text: 'abcde' });
  await laptop.book.clear();
  assert.equal(await last, false);
  assert.deepEqual([laptop.get(), laptop.safe.on, laptop.book.all('entry')], [undefined, false, []]);
});

test('a page can be emptied while it is locked', async (t) => {
  const { laptop, phone } = await world(t);
  await laptop.put({ text: 'One' });
  await laptop.safe.turnOn(PASS);
  await settled(laptop, phone);
  await phone.safe.open(PASS);
  await laptop.put(undefined);
  await settled(laptop, phone);
  assert.deepEqual([laptop.get(), phone.get(), phone.safe.all('entry')], [undefined, undefined, []]);
});

test('the server never gets a page before the key it is locked with', async (t) => {
  const { laptop } = await world(t);
  for (let i = 1; i < 28; i++) await laptop.put({ text: `Day ${i}` }, `2026-11-${String(i).padStart(2, '0')}`);
  await laptop.sync();
  await laptop.safe.turnOn(PASS);
  const sent = [];
  await laptop.book.exchange(async (body) => { sent.push(...body.items.map((i) => i.key)); return (await laptop.web.post('/api/journal', body))[1]; });
  assert.deepEqual([sent[0], sent.length], ['lock', 28]);
});

test('a page that says it is locked, but holds nothing locked, still opens', async (t) => {
  const { laptop } = await world(t);
  await laptop.put({ text: 'Precious words' });
  await laptop.safe.turnOn(PASS);
  const raw = laptop.book.get(`entry/${MON}`);
  await laptop.safe.close();
  await laptop.book.put(`entry/${MON}`, { ...raw, others: [{ at: 5, page: { locked: true, photo: { id: 'aaaabbbbccccdddd2345', w: 4, h: 3 } } }] });
  assert.equal(await laptop.safe.open(PASS), true);
  await laptop.safe.idle();
  assert.deepEqual([laptop.get().text, laptop.get().photo.w, laptop.safe.closed], ['Precious words', 4, 0]);
});

const OTHER = 'another set of words';
const slowly = (device, ms = 20) => { const { put } = device.shelf; device.shelf.put = async (...all) => { const saved = put(...all); await new Promise((done) => { setTimeout(done, ms); }); return saved; }; };

test('what you type while the page before it is still being saved is kept', async (t) => {
  const { laptop } = await world(t);
  await laptop.safe.turnOn(PASS);
  slowly(laptop);
  const first = laptop.put({ text: 'It was a long day.' });
  await new Promise((done) => { setTimeout(done, 10); });
  const second = laptop.put({ text: 'It was a long day. I finally told her.' });
  assert.deepEqual([await first, await second], [true, true]);
  await laptop.safe.close();
  await laptop.open();
  assert.equal(await laptop.safe.open(PASS), true);
  assert.equal(laptop.get().text, 'It was a long day. I finally told her.');
});

test('what you type while the lock is being taken away is kept', async (t) => {
  const { laptop } = await world(t);
  await laptop.safe.turnOn(PASS);
  await laptop.put({ text: 'One.' });
  const type = (more) => { const saved = laptop.put({ text: laptop.get().text + more }); assert.match(laptop.get().text, new RegExp(`${more}$`), 'it shows right away'); return saved; };
  const all = [type(' Two.'), laptop.safe.turnOff(), type(' Three.')];
  for (const word of [' Four.', ' Five.', ' Six.', ' Seven.', ' Eight.']) { await Promise.resolve(); all.push(type(word)); }
  await Promise.all(all);
  await laptop.safe.idle();
  assert.equal(laptop.get().text, 'One. Two. Three. Four. Five. Six. Seven. Eight.');
  await laptop.open();
  assert.equal(laptop.get().text, 'One. Two. Three. Four. Five. Six. Seven. Eight.', 'and nothing is left locked');
});

test('two open devices that keep writing on the same page lose nothing', async (t) => {
  for (const order of ['LPLP', 'LPPL', 'PLLP', 'PLPL']) {
    await t.test(order, async (t) => {
      const { laptop, phone, later } = await world(t);
      await laptop.put({ text: 'Start.' });
      await laptop.safe.turnOn(PASS);
      await settled(laptop, phone);
      await phone.safe.open(PASS);
      await phone.safe.idle();
      for (const [i, who] of [...order].entries()) {
        const device = who === 'L' ? laptop : phone;
        later(1000);
        await device.put({ ...device.get(), text: `${device.get().text} ${who}${i}.` });
        if (i === 1) await laptop.sync();
      }
      for (let i = 0; i < 2; i++) await settled(laptop, phone);
      assert.deepEqual(laptop.get(), phone.get());
      for (const [i, who] of [...order].entries()) assert.ok(JSON.stringify(laptop.get()).includes(`${who}${i}.`), `${who}${i} is lost: ${JSON.stringify(laptop.get())}`);
      assert.deepEqual([laptop.book.waiting, phone.book.waiting], [0, 0]);
    });
  }
});

test('words that wait beside a page are still there when more is written before the lock opens', async (t) => {
  const { laptop, phone, later } = await world(t);
  await laptop.put({ text: 'From the laptop.' });
  await phone.safe.turnOn(PASS);
  await phone.open(); // locked again
  await phone.put({ text: 'From the phone.' });
  await settled(laptop, phone);
  assert.deepEqual([laptop.safe.shut, laptop.get()], [true, SHUT], 'with a lock that is closed, no page shows');
  later(1000);
  await laptop.put({ text: 'From the laptop. And more.' });
  await laptop.safe.open(PASS);
  await settled(laptop, phone);
  for (const words of ['From the laptop. And more.', 'From the phone.']) assert.ok(JSON.stringify(laptop.get()).includes(words), words);
});

test('a forgotten older passphrase takes nothing that is open', async (t) => {
  const { laptop, phone } = await world(t);
  await laptop.safe.turnOn(PASS);
  await laptop.put({ text: 'Open here' });
  await phone.put({ text: 'Only the phone can open this' }, SUN);
  await phone.safe.turnOn(OTHER);
  await laptop.book.put(`entry/${SUN}`, phone.book.get(`entry/${SUN}`));
  await laptop.safe.idle();
  assert.deepEqual([laptop.safe.shut, laptop.safe.closed, laptop.get(SUN)], [false, 1, SHUT]);
  await laptop.safe.forget();
  assert.deepEqual([laptop.get().text, laptop.get(SUN), laptop.safe.on, laptop.safe.closed], ['Open here', undefined, true, 0]);
  await laptop.open();
  assert.deepEqual([laptop.safe.shut, await laptop.safe.open(PASS), laptop.get().text], [true, true, 'Open here']);
});

test('a photo survives a lock that is set on one device and taken away on the other', async (t) => {
  const { laptop, phone, later, online } = await world(t);
  const first = await laptop.add('beach');
  await settled(laptop, phone);
  assert.equal(await phone.see(), 'beach');
  await laptop.safe.turnOn(PASS);
  await settled(laptop, phone);
  await phone.safe.open(PASS);
  assert.equal(await phone.safe.turnOff(), undefined);
  await settled(phone, laptop);
  later(DAY * 2);
  await settled(phone, laptop);
  assert.deepEqual([await phone.see(), await laptop.see(), online()], ['beach', 'beach', [first]]);
});

test('a photo is found under its other name when a page names a copy that is gone', async (t) => {
  const { laptop, phone, later, online } = await world(t);
  await laptop.add('beach');
  await laptop.put({ ...laptop.get(), text: 'At the sea' });
  await laptop.safe.turnOn(PASS);
  const { photo } = laptop.get();
  await laptop.safe.turnOff();
  await laptop.sync();
  const [plain] = online();
  assert.notEqual(photo.id, plain);
  await laptop.put({ ...laptop.get(), photo }); // as after two devices changed the lock at the same time
  await laptop.safe.idle();
  assert.equal(await laptop.see(), 'beach');
  later(DAY + 60000);
  await laptop.photos.tidy();
  await settled(laptop, phone);
  await phone.safe.open(PASS);
  assert.deepEqual([await laptop.see(), await phone.see()], ['beach', 'beach']);
});

test('a photo that is locked with an older passphrase asks for it, and the words stay without it', async (t) => {
  for (const knows of [true, false]) {
    await t.test(knows ? 'with it' : 'forgotten', async (t) => {
      const { laptop, phone } = await world(t);
      await phone.safe.turnOn(OTHER);
      await phone.add('harbour');
      await phone.put({ ...phone.get(), text: 'Boats' });
      const page = phone.get();
      await laptop.safe.turnOn(PASS);
      await laptop.photos.put(page.photo.id, (await phone.shelf.one('photos', page.photo.id)).bytes);
      const keys = { ...phone.book.get('lock').keys, ...laptop.book.get('lock').keys };
      await laptop.book.put('lock', { ...laptop.book.get('lock'), keys });
      await laptop.put(page);
      await laptop.safe.idle();
      assert.deepEqual([laptop.get().text, laptop.safe.closed], ['Boats', 1]);
      assert.match(await laptop.safe.turnOff(), /passphrase you used before/);
      if (knows) {
        assert.equal(await laptop.safe.open(OTHER), true);
        await laptop.safe.idle();
        assert.deepEqual([laptop.safe.closed, await laptop.see(), laptop.get().photo.key === laptop.book.get('lock').use], [0, 'harbour', true]);
      } else {
        await laptop.safe.forget();
        assert.deepEqual([laptop.get(), laptop.safe.closed, laptop.safe.on], [{ text: 'Boats' }, 0, true]);
      }
    });
  }
});

test('every device reads a page with two versions the same way, whichever other passphrases it knows', async (t) => {
  const { laptop, phone } = await world(t);
  const kept = async (page) => { await laptop.put(page); await laptop.safe.idle(); return laptop.book.get(`entry/${MON}`); };
  await laptop.safe.turnOn(OTHER);
  const was = await kept({ text: 'Two' });
  await laptop.safe.turnOff();
  await laptop.safe.turnOn(PASS);
  const [one, two] = [await kept({ text: 'One' }), await kept({ text: 'Two' })];
  await phone.book.put('lock', laptop.book.get('lock'));
  await phone.safe.open(PASS); // and never the other one
  for (const device of [laptop, phone]) {
    await device.book.put(`entry/${MON}`, { ...one, others: [{ at: 1, page: two, was }] });
    await device.safe.idle();
  }
  assert.deepEqual(laptop.get(), phone.get());
  assert.ok(JSON.stringify(phone.get()).includes('Two'));
});

test('pages stay readable in this browser until the locked ones are online, and the settings can say so', async (t) => {
  const { laptop } = await world(t);
  await laptop.put({ text: 'Tahimik na araw' });
  await laptop.sync();
  await laptop.safe.turnOn(PASS);
  assert.deepEqual([laptop.safe.uncovered, laptop.raw().includes('Tahimik')], [true, true]);
  await laptop.sync();
  assert.deepEqual([laptop.safe.uncovered, laptop.raw().includes('Tahimik')], [false, false]);
});

/** Numbers that look random, and are the same every time. */
const dice = (seed) => { let a = Math.imul(seed, 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };

test('whatever order two devices write, lock, open and save in, no word and no photo is lost', async (t) => {
  t.mock.method(console, 'warn', () => {});
  for (let seed = 1; seed <= 20; seed++) {
    await t.test(`order ${seed}`, async (t) => {
      const roll = dice(seed);
      const any = (list) => list[Math.floor(roll() * list.length)];
      const { laptop, phone, later } = await world(t);
      const [devices, said, pictures, running, syncing] = [[laptop, phone], [], new Map(), new Set(), new Set()];
      const steps = [
        ...Array(6).fill((d, date, i) => { const page = d.get(date); if (page === SHUT) return null; said.push([date, `w${i};`]); return d.put({ ...page, text: `${page?.text ?? ''}w${i};` }, date); }),
        ...Array(2).fill(async (d, date, i) => {
          if (d.safe.shut || d.get(date) === SHUT) return;
          const { photo } = await d.photos.add({ bytes: picture(`p${i}`), w: 4, h: 3 });
          const page = d.get(date);
          if (page === SHUT || page?.photo) return;
          pictures.set(photo.first ?? photo.id, [date, `p${i}`]);
          await d.put({ ...page, photo }, date);
        }),
        ...Array(2).fill((d) => (d.safe.on ? null : d.safe.turnOn(any([PASS, OTHER])))),
        (d) => (d.safe.on && !d.safe.shut ? d.safe.turnOff() : null),
        ...Array(2).fill((d) => d.safe.open(any([PASS, OTHER]))),
        (d) => (d.safe.on && !d.safe.shut ? d.safe.close() : null),
        async (d) => { await Promise.allSettled(running); await d.safe.idle(); await d.open(); },
        async (d) => { await Promise.allSettled(running); later(DAY + 1000); await d.photos.tidy(); },
        ...Array(6).fill(async (d) => { if (syncing.has(d)) return; syncing.add(d); await d.sync().finally(() => syncing.delete(d)); }),
      ];
      for (let i = 0; i < 40; i++) {
        later(1000 + Math.floor(roll() * 5000));
        const [step, device, date, wait] = [any(steps), any(devices), any([MON, SUN]), roll() < 0.6];
        const run = Promise.resolve(step(device, date, i));
        if (wait) await run; else { running.add(run); run.finally(() => running.delete(run)); }
      }
      await Promise.all(running);
      for (let i = 0; i < 4; i++) {
        for (const d of devices) await d.sync();
        for (const d of devices) for (const pass of [PASS, OTHER]) if (d.safe.shut || d.safe.closed) await d.safe.open(pass);
      }
      await settled(...devices);
      for (const date of [MON, SUN]) assert.deepEqual(laptop.get(date), phone.get(date), 'both show the same');
      for (const [date, word] of said) assert.ok(JSON.stringify(laptop.get(date) ?? '').includes(word), `${word} of ${date} is lost`);
      for (const d of devices) for (const [name, [date, what]] of pictures) {
        const page = d.get(date);
        const photo = [page.photo, ...(page.also ?? []).map((x) => x.photo)].find((x) => (x?.first ?? x?.id) === name);
        assert.equal(photo && read(await d.photos.open(photo)), what, `${what} of ${date} is lost`);
      }
      assert.deepEqual(devices.map((d) => d.book.waiting), [0, 0], 'nothing goes back and forth');
    });
  }
});
