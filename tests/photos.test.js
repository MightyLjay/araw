// The photos of the journal, on several devices that save to the real server code.
import assert from 'node:assert/strict';
import test from 'node:test';
import { merged, openJournal } from '../public/js/journal.js';
import { fitted, named, openPhotos, typeOf } from '../public/js/photos.js';
import { openShelf } from '../public/js/shelf.js';
import { DAY, HOME, setUp } from './stand-in.js';
import { pretendIndexedDB } from './stand-in-shelf.js';

const TODAY = '2026-12-28';
const picture = (text) => new TextEncoder().encode(`RIFF ${text}`).buffer;
const read = (bytes) => bytes && new TextDecoder().decode(bytes).slice(5);
const ours = { 'sec-fetch-site': 'same-origin', origin: HOME };

async function world(t) {
  const all = setUp(t);
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 28, 18).getTime() });
  const net = { down: false, sent: [] };
  async function device() {
    const web = all.browser();
    await web.signIn();
    const db = pretendIndexedDB();
    const call = async (method, path, body) => {
      if (net.down) throw new TypeError('Failed to fetch');
      net.sent.push(`${method} ${path.split('?')[0]}`);
      const answer = await web.send(path, { method, body, headers: ours });
      if (!answer.ok) throw Object.assign(new Error((await answer.json()).error), { status: answer.status });
      return answer;
    };
    const self = {
      web, db, call,
      async open() {
        self.shelf = await openShelf({ indexedDB: db, Channel: null });
        self.book = await openJournal({ shelf: self.shelf });
        self.photos = await openPhotos({ shelf: self.shelf, book: self.book, signedIn: () => true, net: {
          list: async () => (await call('GET', '/api/photos')).json(), get: async (id) => (await call('GET', `/api/photo?id=${id}`)).arrayBuffer(),
          put: (id, bytes) => call('PUT', `/api/photo?id=${id}`, bytes), drop: (ids) => call('POST', '/api/photos/drop', JSON.stringify({ ids })),
        } });
      },
      async sync() {
        await self.book.exchange(async (body) => (await web.post('/api/journal', body))[1]);
        await self.photos.exchange((await web.get('/api/photos'))[1].era);
      },
      async add(text, date = TODAY) { const { photo } = await self.photos.add({ bytes: picture(text), w: 4, h: 3 }); await self.set(photo, date); return photo.id; },
      set: (photo, date = TODAY) => { const { photo: _, ...page } = self.book.get(`entry/${date}`) ?? {}; const next = { ...page, ...(photo && { photo }) }; return self.book.put(`entry/${date}`, Object.keys(next).length ? next : undefined); },
      see: async (date = TODAY) => { const { photo } = self.book.get(`entry/${date}`) ?? {}; return photo && read(await self.photos.bytesOf(photo.id)); },
    };
    await self.open();
    return self;
  }
  return { ...all, net, laptop: await device(), phone: await device(), device, later: (ms) => t.mock.timers.setTime(Date.now() + ms), online: () => all.rows('SELECT id FROM photos').map((r) => r.id) };
}

test('a photo keeps its shape, and is never made bigger', () => {
  assert.deepEqual([fitted(4000, 3000), fitted(3000, 4000), fitted(800, 600), fitted(9000, 3)], [{ w: 1280, h: 960 }, { w: 960, h: 1280 }, { w: 800, h: 600 }, { w: 1280, h: 1 }]);
  assert.deepEqual([[0xff, 0xd8], [0x89, 0x50], [0x52, 0x49]].map((b) => typeOf(new Uint8Array(b).buffer)), ['image/jpeg', 'image/png', 'image/webp']);
});

test('a photo reaches the other device, and nothing of it can be read online', async (t) => {
  const { laptop, phone, rows, net } = await world(t);
  const id = await laptop.add('the sea');
  assert.equal(laptop.photos.waiting, 1);
  await laptop.sync();
  assert.equal(laptop.photos.waiting, 0);
  await phone.sync();
  assert.equal(await phone.see(), 'the sea');
  assert.ok(await phone.shelf.one('photos', id), 'it is kept there for when there is no connection');
  net.down = true;
  assert.equal(await phone.see(), 'the sea');
  net.down = false;
  const [row] = rows('SELECT * FROM photos');
  assert.ok(!Buffer.from(row.value.split('.')[1], 'base64').includes('the sea') && !row.value.includes('RIFF'));
  assert.equal(row.size, picture('the sea').byteLength);
  net.sent.length = 0;
  await laptop.photos.exchange((await laptop.web.get('/api/photos'))[1].era);
  assert.deepEqual(net.sent, [], 'nothing is asked when nothing changed');
});

test('a photo from another account or another place cannot be opened', async (t) => {
  const { laptop, env, rows, browser } = await world(t);
  const id = await laptop.add('mine');
  await laptop.sync();
  env.DB.raw.prepare('UPDATE photos SET id = ?').run('z'.repeat(20));
  assert.equal((await laptop.web.send(`/api/photo?id=${'z'.repeat(20)}`, { headers: ours })).status, 500);
  env.DB.raw.prepare('UPDATE photos SET id = ?').run(id);
  const stranger = browser();
  for (const [method, path, body] of [['GET', '/api/photos'], ['GET', `/api/photo?id=${id}`], ['PUT', `/api/photo?id=${id}`, 'x'], ['POST', '/api/photos/drop', '{"ids":[]}']]) {
    assert.equal((await stranger.send(path, { method, body, headers: ours })).status, 401, path);
    assert.equal((await laptop.web.send(path, { method, body, headers: { 'sec-fetch-site': 'cross-site', origin: 'https://elsewhere.example' } })).status, 403, path);
  }
  const answer = await laptop.web.send(`/api/photo?id=${id}`, { headers: ours });
  assert.deepEqual([answer.headers.get('content-type'), answer.headers.get('cache-control'), answer.headers.get('x-content-type-options')], ['application/octet-stream', 'no-store', 'nosniff']);
  assert.equal(rows('SELECT * FROM photos').length, 1);
});

test('the server refuses what is no photo, and stops before the free space is full', async (t) => {
  const { laptop, env, rows } = await world(t);
  const put = async (id, body) => { const a = await laptop.web.send(`/api/photo?id=${id}`, { method: 'PUT', body, headers: ours }); return [a.status, (await a.json()).error]; };
  assert.equal((await put('../x', 'x'))[0], 400);
  assert.equal((await put('short', 'x'))[0], 400);
  assert.equal((await put('a'.repeat(20), ''))[0], 400);
  assert.equal((await put('a'.repeat(20), new Uint8Array(300001)))[0], 413);
  assert.deepEqual(await put('a'.repeat(20), 'first'), [200, undefined]);
  assert.deepEqual(await put('a'.repeat(20), 'second'), [200, undefined]);
  assert.equal(read(await (await laptop.web.send(`/api/photo?id=${'a'.repeat(20)}`, { headers: ours })).arrayBuffer()), '', 'a photo never changes');
  assert.equal(rows('SELECT size FROM photos')[0].size, 5);
  env.DB.raw.prepare('UPDATE photos SET size = 280000000').run();
  assert.match((await put('b'.repeat(20), 'x')).join(' '), /507 .*full/);
  assert.equal((await laptop.web.send('/api/photos/drop', { method: 'POST', body: '{"ids":["x"]}', headers: ours })).status, 400);
});

test('a photo that was taken away can come back for a day, and is then deleted everywhere', async (t) => {
  const { laptop, phone, later, online } = await world(t);
  const id = await laptop.add('blurry');
  await laptop.add('kept', '2026-12-27');
  await laptop.sync();
  await phone.sync();
  await phone.see();
  await laptop.set(undefined);
  await laptop.sync();
  assert.ok(online().includes(id), 'Undo still works');
  await laptop.set({ id, w: 4, h: 3 });
  assert.equal(await laptop.see(), 'blurry');
  await laptop.set(undefined);
  later(DAY + 60000);
  await laptop.sync();
  assert.equal(online().includes(id), false);
  assert.equal(online().length, 1, 'the other day keeps its photo');
  await phone.sync();
  await phone.photos.tidy();
  assert.equal(await phone.shelf.one('photos', id), undefined);
  await laptop.photos.tidy();
  assert.deepEqual([await laptop.see('2026-12-27'), await laptop.shelf.one('photos', id)], ['kept', undefined]);
});

test('photos are never deleted by a browser that has not read the journal', async (t) => {
  const { laptop, device, later, online } = await world(t);
  await laptop.add('mine');
  await laptop.sync();
  later(3 * DAY);
  const tablet = await device();
  await tablet.photos.exchange((await tablet.web.get('/api/photos'))[1].era);
  assert.equal(online().length, 1);
  await tablet.photos.tidy();
  await tablet.sync();
  assert.equal(await tablet.see(), 'mine');
});

test('two photos for the same day: both stay until you choose', async (t) => {
  const { laptop, phone, later, online } = await world(t);
  await laptop.book.put(`entry/${TODAY}`, { text: 'Same page' });
  await laptop.sync();
  await phone.sync();
  const first = await laptop.add('from the laptop');
  later(1000);
  const second = await phone.add('from the phone');
  await laptop.sync();
  await phone.sync();
  await laptop.sync();
  for (const d of [laptop, phone]) {
    const page = d.book.get(`entry/${TODAY}`);
    assert.deepEqual([page.photo.id, page.also.map((x) => x.photo.id), page.text], [second, [first], 'Same page']);
  }
  later(2 * DAY);
  await phone.sync();
  assert.equal(online().length, 2, 'the other one is still named, so it stays');
  assert.deepEqual([...named([['x', phone.book.get(`entry/${TODAY}`)]])].sort(), [first, second].sort());
  const photo = { id: 'a', w: 1, h: 1 };
  assert.deepEqual(merged('entry/x', { photo, text: 'a' }, { value: { text: 'a' }, at: 1 }, { value: { photo, text: 'b' }, at: 2 }), { text: 'b' }, 'a photo that was taken away stays away');
});

test('after everything online is deleted, the photos here are sent again', async (t) => {
  const { laptop, online } = await world(t);
  await laptop.add('mine');
  await laptop.sync();
  await laptop.web.post('/api/erase');
  assert.deepEqual(online(), []);
  await laptop.web.signIn();
  await laptop.sync();
  assert.equal(online().length, 1);
});

test('when this browser has no room, the photo is there until the page is closed', async (t) => {
  const { laptop } = await world(t);
  laptop.db.full = true;
  const { safe, photo } = await laptop.photos.add({ bytes: picture('big'), w: 4, h: 3 });
  assert.equal(safe, false);
  assert.equal(read(await laptop.photos.bytesOf(photo.id)), 'big');
});
