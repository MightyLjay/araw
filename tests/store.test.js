// Saving in the browser: moving to the bigger storage, and saying so when something can't be saved.
import assert from 'node:assert/strict';
import test from 'node:test';
import { openShelf } from '../public/js/shelf.js';
import { given, pretendIndexedDB, pretendLocalStorage } from './stand-in-shelf.js';

const MINE = 'araw.mine.v1';
const SYNC = 'araw.sync.v1';
let copies = 0;
/** store.js as a page that has just been opened has it: nothing remembered from before. */
const newStore = () => import(`../public/js/store.js?${++copies}`);
const task = (id) => ({ id, title: `To-do ${id}`, minutes: 30, custom: true, made: 1 });
const day = (tasks = [], more = {}) => ({ date: '2026-12-30', done: {}, answered: {}, plan: {}, tasks, events: [], changed: {}, projects: {}, ...more });
const inside = (db, key = MINE) => JSON.parse(db.tables.get('kept').get(key) ?? 'null');
function browser(t, { old = {}, room } = {}) {
  const [indexedDB, localStorage] = [pretendIndexedDB(), pretendLocalStorage(room)];
  for (const [key, value] of Object.entries(old)) localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  given(t, { indexedDB, localStorage, BroadcastChannel: null });
  t.mock.method(console, 'warn', () => {});
  return { db: indexedDB, small: localStorage };
}

test('your day moves to the bigger storage with nothing lost', async (t) => {
  const old = day([task('a'), task('b')], { answered: { m: true }, events: [{ id: 'e', title: 'Trip', date: '2027-01-04' }], projects: { 'p/1': { text: 'ñ 日本' } } });
  const sync = { seq: 4, items: { 'task/a': { value: task('a'), at: 1, sent: false } } };
  const { db, small } = browser(t, { old: { [MINE]: old, [SYNC]: sync, 'araw.settings.v1': { city: 1 } } });
  const store = await newStore();
  await store.open();
  assert.deepEqual([inside(db), inside(db, SYNC)], [old, sync]);
  assert.deepEqual([...small.kept.keys()].sort(), ['araw.moved', 'araw.settings.v1'], 'the old copy goes, and the settings stay');
  assert.deepEqual([store.load('mine', '2026-12-30').tasks.length, store.syncState().seq, store.has('mine')], [2, 4, true]);
  assert.equal(await store.save('mine', day([task('c')])), true);
  assert.equal(inside(db).tasks[0].id, 'c');
  const again = await newStore();
  await again.open();
  assert.equal(again.load('mine', '2026-12-30').tasks[0].id, 'c', 'and it is there the next time');
});

test('the old copy stays when the bigger storage has no room for it', async (t) => {
  const { db, small } = browser(t, { old: { [MINE]: day([task('a')]) } });
  db.full = true;
  const store = await newStore();
  assert.equal(await store.open(), null);
  assert.ok(small.kept.has(MINE));
  assert.equal(store.load('mine', '2026-12-30').tasks.length, 1);
  assert.equal(await store.save('mine', day([task('a'), task('b')])), true, 'and it goes on being used');
  assert.equal(JSON.parse(small.kept.get(MINE)).tasks.length, 2);
});

test('what a tab with an earlier Araw saved in the old place is taken in', async (t) => {
  const { db, small } = browser(t, { old: { [MINE]: day([task('a')]) } });
  await (await newStore()).open();
  small.setItem(MINE, JSON.stringify(day([task('a'), task('late')], { events: [{ id: 'e', title: 'Late' }] })));
  const store = await newStore();
  await store.open();
  assert.deepEqual(inside(db).tasks.map((x) => x.id), ['a', 'late']);
  assert.equal(inside(db).events.length, 1);
  assert.equal(small.kept.has(MINE), false);
  // Signed in, the server has most of it. Only what wasn't sent yet is new, and the newest counts.
  await store.setSyncState({ seq: 9, era: 'x', items: { 'task/a': { value: task('a'), at: 50, sent: true } } });
  await store.save('mine', day([task('a')]));
  small.setItem(MINE, JSON.stringify(day([task('a'), task('gone'), task('new')])));
  small.setItem(SYNC, JSON.stringify({ seq: 3, items: { 'task/a': { value: { ...task('a'), title: 'older' }, at: 20, sent: false }, 'task/gone': { value: task('gone'), at: 5, sent: true }, 'task/new': { value: task('new'), at: 60, sent: false } } }));
  const next = await newStore();
  await next.open();
  assert.deepEqual(inside(db).tasks.map((x) => x.title).sort(), ['To-do a', 'To-do new']);
  assert.equal(next.syncState().items['task/new'].sent, false, 'it still has to be sent');
  assert.equal(next.syncState().seq, 9);
});

test('a save that fails is reported, and made up for once there is room', async (t) => {
  const { db } = browser(t);
  const store = await newStore();
  await store.open();
  const told = [];
  store.onProblem((why) => told.push(why));
  await store.save('mine', day([task('a')]));
  db.full = true;
  assert.equal(await store.save('mine', day([task('a'), task('b')])), false);
  assert.deepEqual([store.problem(), inside(db).tasks.length], ['full', 1]);
  assert.equal(store.load('mine', '2026-12-30').tasks.length, 2, 'the page still has it');
  assert.equal(await store.retry('mine', day([task('a'), task('b')])), false);
  db.full = false;
  assert.equal(await store.retry('mine', day([task('a'), task('b')])), true);
  assert.deepEqual([store.problem(), inside(db).tasks.length, told], ['', 2, ['full', '']]);
});

test('the small storage says when it is full, and when it never saves anything', async (t) => {
  const { small } = browser(t, { room: 400 });
  const store = await newStore();
  assert.equal(await store.save('sample', day()), true);
  assert.equal(await store.save('sample', day([task('x'.repeat(400))])), false);
  assert.equal(store.problem(), 'full');
  assert.equal(await store.save('sample', day()), true);
  assert.equal(store.problem(), '');
  small.kept.clear();
  small.room = 0;
  assert.equal(await store.save('sample', day()), false);
  assert.deepEqual([store.problem(), store.works()], ['refused', false]);
});

test('a day that is out of reach is not taken for an empty one', async (t) => {
  const { db } = browser(t, { old: { [MINE]: day([task('a')]) } });
  await (await newStore()).open();
  db.refuses = true;
  const store = await newStore();
  await store.open();
  assert.equal(store.problem(), 'stuck');
  await store.save('mine', day([task('b')]));
  assert.equal(store.problem(), 'stuck', 'still, as the rest is out of reach');
  db.refuses = false;
  const next = await newStore();
  await next.open();
  assert.deepEqual([next.problem(), next.load('mine', '2026-12-30').tasks.map((x) => x.id)], ['', ['a', 'b']]);
});

test('the shelf keeps tables at hand, and pays back what it owes', async (t) => {
  const { db } = browser(t);
  const shelf = await openShelf();
  const pages = await shelf.use('pages');
  await shelf.put('pages', [['a', { n: 1 }], ['b', { n: 2 }]]);
  await shelf.put('photos', [['p', 'big']]);
  assert.deepEqual([pages.get('a'), shelf.table('photos'), await shelf.one('photos', 'p')], [{ n: 1 }, undefined, 'big']);
  db.full = true;
  await assert.rejects(shelf.put('pages', [['a', { n: 3 }], ['b', undefined]]), { name: 'QuotaExceededError' });
  assert.deepEqual([pages.get('a').n, pages.has('b'), db.tables.get('pages').get('a').n, shelf.owes], [3, false, 1, true]);
  db.full = false;
  await shelf.put('pages', [['c', { n: 4 }]]);
  assert.deepEqual([db.tables.get('pages').get('a').n, db.tables.get('pages').has('b'), shelf.owes], [3, false, false]);
  db.db.onversionchange(); // a newer Araw in another tab
  await shelf.put('pages', [['d', { n: 5 }]]);
  assert.equal(db.opened, 2, 'opened again when it is needed');
  await shelf.clear('pages');
  assert.deepEqual([pages.size, db.tables.get('pages').size, db.tables.get('photos').size], [0, 0, 1]);
});
