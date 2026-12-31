// Several devices saving to the real server code, each with its own storage, cookies and sign-in.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../public/js/account.js';
import { keyOf } from '../public/js/dates.js';
import { openGym } from '../public/js/gym.js';
import { createMine } from '../public/js/mine.js';
import { openShelf } from '../public/js/shelf.js';
import * as store from '../public/js/store.js';
import worker from '../server/worker.js';
import { setUp } from './stand-in.js';
import { pretendIndexedDB } from './stand-in-shelf.js';

const task = (id, more) => ({ id: `own-${id}`, title: id, made: 1, minutes: 30, custom: true, ...more });

function world(t) {
  const { browser, env, rows } = setUp(t);
  const google = globalThis.fetch;
  let using = null;
  const net = { down: false, broken: false };
  t.mock.method(globalThis, 'fetch', (url, init = {}) => {
    if (!url.startsWith('/')) return google(url, init);
    if (net.down) return Promise.reject(new TypeError('Failed to fetch'));
    if (net.broken) return Promise.resolve(new Response('Oops', { status: 500 }));
    return using.web.send(url, { method: init.method, body: init.body, headers: { 'sec-fetch-site': 'same-origin', origin: 'https://araw.example' } });
  });
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => (before ? Object.defineProperty(globalThis, 'localStorage', before) : delete globalThis.localStorage));
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => using.storage });

  function device() {
    const kept = new Map();
    const self = {
      web: browser(),
      storage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) },
      signIn: () => self.web.signIn(),
      /** Opens the page, which reads the day and asks the server for news. */
      async open() { using = self; self.account = createAccount({ onDay() {}, onChange() {}, gym: async () => self.gym ?? null, onCity: () => self.mine.followCity() }); self.mine = createMine(() => {}, self.account); store.save('mine', store.load('mine', keyOf())); self.account.changed(); await self.account.check(); return self; },
      async sync() { using = self; await self.account.sync(); return self; },
      async change(update, send = true) { using = self; const day = store.load('mine', keyOf()); update(day); store.save('mine', day); self.account.changed(); if (send) await self.account.sync(); },
      day() { using = self; return store.load('mine', keyOf()); },
      get tasks() { return self.day().tasks.map((x) => x.title); },
      use(run) { using = self; return run(self.account); },
      /** Picks a city for the weather, as the form in the settings does. */
      async pick(place, send = true) { using = self; await self.mine.useCity(place); if (send) await self.account.sync(); },
      get city() { return self.mine.city; },
    };
    return self;
  }
  const at = (day, hour, month = 11) => t.mock.timers.setTime(new Date(2026, month, day, hour).getTime());
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 11, 28, 18) });
  return { device, at, net, env, rows };
}
async function pair(t) {
  const w = world(t);
  const [laptop, phone] = [w.device(), w.device()];
  await laptop.signIn();
  await phone.signIn();
  await laptop.open();
  await phone.open();
  return { ...w, laptop, phone };
}

test('a task un-ticked on the phone is still there when the laptop opens the next day', async (t) => {
  const { laptop, phone, at } = await pair(t);
  await laptop.change((s) => { s.tasks.push(task('a'), task('b')); s.done['own-a'] = true; });
  at(28, 20);
  await phone.sync();
  await phone.change((s) => { delete s.done['own-a']; });
  at(29, 8);
  await laptop.open();
  await phone.sync();
  assert.deepEqual([laptop.tasks, phone.tasks], [['a', 'b'], ['a', 'b']]);
});

test('a task that stays ticked is over the next day, everywhere', async (t) => {
  const { laptop, phone, at } = await pair(t);
  await laptop.change((s) => { s.tasks.push(task('a'), task('b')); s.done['own-a'] = true; });
  await phone.sync();
  at(29, 8);
  await phone.open();
  await laptop.sync();
  assert.deepEqual([laptop.tasks, phone.tasks], [['b'], ['b']]);
  await laptop.change((s) => { s.tasks = []; });
  await phone.sync();
  assert.deepEqual(phone.tasks, [], 'deleting one still works');
});

test('an old event that was moved ahead is not deleted by a device that slept', async (t) => {
  const { laptop, phone, at } = await pair(t);
  await laptop.change((s) => { s.events.push({ id: 'own-e', own: true, title: 'Trip', date: '2026-12-29', start: 600, end: 660 }); });
  await phone.sync();
  t.mock.timers.setTime(new Date(2027, 1, 20, 9).getTime());
  await laptop.open();
  await laptop.change((s) => { s.events[0].date = '2027-03-20'; });
  t.mock.timers.setTime(new Date(2027, 2, 10, 9).getTime());
  await phone.open();
  await laptop.sync();
  assert.deepEqual([laptop.day().events.map((e) => e.date), phone.day().events.map((e) => e.date)], [['2027-03-20'], ['2027-03-20']]);
});

test('signing out keeps the day when it is not saved online any more', async (t) => {
  const { laptop, phone, rows } = await pair(t);
  await phone.change((s) => { s.tasks.push(task('only here')); });
  assert.equal(await laptop.use((a) => a.erase()), true);
  assert.equal(await phone.use((a) => a.signOut()), false);
  assert.deepEqual(phone.tasks, ['only here']);
  assert.equal(rows('SELECT * FROM items').length, 0);
  await laptop.signIn();
  await laptop.open();
  await laptop.sync();
  assert.equal(await laptop.use((a) => a.signOut()), true);
  assert.deepEqual(laptop.tasks, [], 'saved online, so it leaves this browser');
});

test('signing out waits for what another tab did in the gym, also when this page never heard of it', async (t) => {
  const { device } = world(t);
  const laptop = device();
  const db = pretendIndexedDB();
  const open = async () => openGym({ shelf: await openShelf({ indexedDB: db, Channel: null, name: 'araw-gym', tables: ['kept', 'gym', 'sample'] }) }); // no word goes between the two
  laptop.gym = await open();
  await laptop.signIn();
  await laptop.open();
  const tab = await open();
  const workout = { id: 'workout-1', name: 'Push', start: 1, end: 2, exercises: [{ name: 'Dips', sets: [{ kg: 0, reps: 12 }] }] };
  await tab.saveDraft({ name: 'Push', start: 1, exercises: [{ name: 'Dips', sets: [{ kg: '', reps: '12', done: false, targetReps: 10 }] }] });
  await assert.rejects(laptop.use((a) => a.signOut()), /workout is still going on/);
  await tab.saveWorkout(workout);
  await tab.saveDraft(null);
  await assert.rejects(laptop.use((a) => a.signOut()), /Another tab/);
  assert.equal((await open()).data.workouts.length, 1, 'and nothing is cleared');
  laptop.gym = await open(); // after a reload
  assert.equal(await laptop.use((a) => a.signOut()), true);
  assert.equal((await open()).data.workouts.length, 0);
});

test('a change made offline keeps the time it was made', async (t) => {
  const { laptop, phone, at, net } = await pair(t);
  await laptop.change((s) => { s.tasks.push(task('a')); });
  await phone.sync();
  at(29, 9);
  net.down = true;
  await phone.open(); // the page opens from its own copy
  at(29, 10);
  await phone.change((s) => { s.tasks[0].title = 'earlier, offline'; }, false);
  net.down = false;
  at(29, 12);
  await laptop.change((s) => { s.tasks[0].title = 'later'; });
  at(29, 15);
  await phone.use((a) => a.tick());
  await phone.use((a) => a.check());
  await laptop.sync();
  assert.deepEqual([laptop.tasks, phone.tasks], [['later'], ['later']]);
});

test('a bad first answer does not switch saving off', async (t) => {
  const { device, net, rows } = world(t);
  const laptop = device();
  await laptop.signIn();
  net.broken = true;
  await laptop.open();
  net.broken = false;
  await laptop.change((s) => { s.tasks.push(task('a')); }, false);
  await laptop.use((a) => { a.tick(); return a.check(); });
  assert.equal(laptop.use((a) => a.state), 'in');
  assert.equal(rows("SELECT * FROM items WHERE key LIKE 'task/%'").length, 1);
});

test('a deletion that arrives months late still reaches a device in daily use', async (t) => {
  const { laptop, phone, env } = await pair(t);
  await laptop.change((s) => { s.tasks.push(task('a'), task('b')); });
  await phone.sync();
  await phone.change((s) => { s.tasks = s.tasks.filter((x) => x.title !== 'a'); }, false);
  const start = Date.now();
  for (let day = 1; day <= 130; day++) {
    t.mock.timers.setTime(start + day * 864e5);
    if (day === 100) { await phone.signIn(); await phone.open(); } // signed out by now, after 90 days unused
    await worker.scheduled({ scheduledTime: Date.now() }, env); // the clean-up comes before the laptop looks
    await laptop.open();
  }
  assert.deepEqual([laptop.tasks, phone.tasks], [['b'], ['b']]);
});

test('a broken saved day still opens, and never deletes what is online', (t) => {
  const kept = new Map();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, 'localStorage', before) : delete globalThis.localStorage));
  const task = { id: 't1', title: 'Gym' };
  const open = (value) => { kept.set('araw.mine.v1', typeof value === 'string' ? value : JSON.stringify(value)); return store.load('mine', '2026-12-31'); };

  const half = open({ date: '2026-12-31', tasks: [task, null, { title: 5 }], events: 5, projects: [1] });
  assert.deepEqual([half.tasks, half.events, half.projects, half.done], [[task], [], {}, {}], 'what is fine is kept');
  assert.equal(store.has('mine'), false, 'so the copy online is read again in full');
  for (const junk of ['{', 'null', '[]', '12', '"x"']) assert.deepEqual([open(junk).tasks, store.has('mine')], [[], false], junk);
  open({ date: '2026-12-31', tasks: [task], events: [] });
  assert.equal(store.has('mine'), true, 'an older day without every part is fine');
});

const MANILA = { name: 'Manila', lat: 14.6, lon: 121 };
const CEBU = { name: 'Cebu City', lat: 10.3, lon: 123.9 };
const DAVAO = { name: 'Davao', lat: 7.1, lon: 125.6 };

test('a city picked on one device is the city on every device', async (t) => {
  const { laptop, phone, device, at, rows } = await pair(t);
  await laptop.pick(CEBU);
  await phone.sync();
  assert.equal(phone.city, 'Cebu City');
  assert.equal(laptop.use((a) => a.waiting), 0);
  await phone.open(); // still there after a reload, before anything is asked
  assert.equal(phone.city, 'Cebu City');

  at(28, 19);
  await phone.pick(DAVAO);
  await laptop.sync();
  assert.deepEqual([laptop.city, phone.city], ['Davao', 'Davao'], 'the newest pick counts');

  const tablet = device();
  await tablet.signIn();
  await tablet.open();
  assert.equal(tablet.city, 'Davao', 'and a new device starts with it');
  assert.equal(rows("SELECT * FROM items WHERE key = 'setting/city'").length, 1);
  const [{ seq }] = rows('SELECT seq FROM owners');
  for (const one of [laptop, phone, tablet, laptop]) await one.sync();
  assert.equal(rows('SELECT seq FROM owners')[0].seq, seq, 'and then nothing is sent over and over');
});

test('the newest pick of a city counts, also when it was made offline or arrives late', async (t) => {
  const { laptop, phone, at, net } = await pair(t);
  net.down = true;
  await laptop.pick(CEBU); // at 6 pm, without a connection
  assert.equal(laptop.use((a) => a.waiting), 1);
  net.down = false;
  at(28, 20);
  await phone.pick(DAVAO);
  at(28, 21);
  await laptop.sync();
  await phone.sync();
  assert.deepEqual([laptop.city, phone.city], ['Davao', 'Davao']);
  assert.equal(laptop.use((a) => a.waiting), 0);
  // Picking the older one again is a new pick.
  await laptop.pick(CEBU);
  await phone.sync();
  assert.equal(phone.city, 'Cebu City');
});

test('a city from before it was saved online goes along, but never replaces one that is there', async (t) => {
  const { laptop, phone } = await pair(t);
  const earlier = async (one, place) => { one.use(() => store.setSetting('city', place)); await one.open(); };
  await earlier(laptop, MANILA);
  await phone.sync();
  assert.equal(phone.city, 'Manila');
  await phone.pick(CEBU);
  await laptop.sync();
  await earlier(laptop, DAVAO);
  await phone.sync();
  assert.deepEqual([laptop.city, phone.city], ['Cebu City', 'Cebu City']);
});

test('a city picked while an answer is on its way is kept', async (t) => {
  const { laptop, phone } = await pair(t);
  await phone.pick(CEBU);
  const looking = laptop.use((a) => a.sync());
  const picking = laptop.pick(DAVAO, false);
  await Promise.all([looking, picking]);
  assert.equal(laptop.city, 'Davao');
  await laptop.sync();
  await phone.sync();
  assert.deepEqual([laptop.city, phone.city], ['Davao', 'Davao']);
});

test('after everything online is deleted, the city goes online again with the next sign-in', async (t) => {
  const { laptop, phone, rows } = await pair(t);
  await laptop.pick(CEBU);
  await laptop.use((a) => a.erase());
  assert.equal(rows('SELECT * FROM items').length, 0);
  await laptop.signIn();
  await laptop.open();
  await laptop.sync();
  await phone.signIn();
  await phone.open();
  assert.deepEqual([laptop.city, phone.city], ['Cebu City', 'Cebu City']);
});
