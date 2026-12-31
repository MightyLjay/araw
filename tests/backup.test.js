// One file with everything in it: readable on its own, and able to put everything back.
import assert from 'node:assert/strict';
import test from 'node:test';
import { asFile, changesFrom, joined, readFile, Unreadable } from '../public/js/backup.js';
import { openJournal } from '../public/js/journal.js';
import { memories } from '../public/js/memories.js';
import { openShelf } from '../public/js/shelf.js';
import { pretendIndexedDB } from './stand-in-shelf.js';

const TODAY = '2026-12-29';
const MADE = new Date(2026, 11, 29, 20).getTime();
const NASTY = 'Tricky: </script><script>alert(1)</script> & "quotes" \u2028 ñ 日本 🌅\n\nNew line\\n and <!-- -->';
const state = () => ({ date: TODAY, done: { a: true }, answered: { mail: true }, plan: { b: 600 }, tasks: [{ id: 'a', title: 'Done today', minutes: 30 }, { id: 'b', title: 'Buy <rice>', minutes: 10 }], events: [{ id: 'own-1', own: true, title: 'Trip', date: '2027-01-04', start: 600, end: 700, kind: 'personal' }], changed: {}, projects: { 'p/1': { text: 'A step', done: true, on: TODAY } } });
const pages = () => [...Object.entries(memories(TODAY)), [`entry/${TODAY}`, { text: NASTY, mood: 4, habits: { h1: true }, also: [{ id: '5-x', text: 'Another <b>one</b>', at: 5 }] }], ['habit/h1', { name: 'Read', made: TODAY }]];
const journal = async () => openJournal({ shelf: await openShelf({ indexedDB: pretendIndexedDB(), Channel: null }) });
const inside = (book) => ['day', 'entry', 'habit'].flatMap((kind) => book.all(kind).map(([id, value]) => [`${kind}/${id}`, value]));
const byKey = (list) => [...list].sort((a, b) => (a[0] < b[0] ? -1 : 1));

test('a download, a full wipe and a restore give back exactly the same', async () => {
  const book = await journal();
  for (const [key, value] of pages()) await book.put(key, value);
  const before = inside(book);
  const photo = 'data:image/webp;base64,UklGRg==';
  const file = asFile({ pages: before, state: state(), city: { name: 'Manila' }, photos: new Map([[TODAY, photo]]), today: TODAY, made: MADE }).join('');
  await book.clear();
  assert.deepEqual(inside(book), []);
  const found = readFile(file);
  const { pages: changes, added, both } = changesFrom(found, book.get);
  for (const [key, value] of changes) await book.put(key, value);
  assert.deepEqual(byKey(inside(book)), byKey(before));
  const empty = { date: TODAY, done: {}, answered: {}, plan: {}, tasks: [], events: [], changed: {}, projects: {} };
  assert.deepEqual(joined(empty, found.state), state());
  assert.deepEqual([found.city, found.photos.get(TODAY), both, added > 20], [{ name: 'Manila' }, photo, 0, true]);
  // Once more changes nothing.
  assert.deepEqual([changesFrom(found, book.get).pages, joined(state(), found.state)], [[], state()]);
});

test('the file can be read without Araw, and nothing in it can run', () => {
  const file = asFile({ pages: pages(), state: state(), today: TODAY, about: (entry) => (entry.mood ? [`Mood: ${entry.mood}`] : []) }).join('');
  assert.equal(file.match(/<script/g).length, 1);
  assert.equal(file.match(/<\/script>/g).length, 1);
  const words = file.slice(0, file.indexOf('<script'));
  for (const text of ['Tuesday, December 29, 2026', 'Tricky: &lt;/script&gt;', 'ñ 日本 🌅', 'Movie with Bea', '7:00 pm to 9:30 pm, Movie with Bea, Cinema 2', 'done: Clean the kitchen', 'High of 32°', 'Mood: 4', 'Another &lt;b&gt;one', 'Buy &lt;rice&gt;', 'December 2025']) assert.ok(words.includes(text), text);
  assert.ok(!words.includes('Done today'), 'only what is still open is listed');
  assert.ok(words.indexOf('December 2025') < words.indexOf('December 2026'));
});

test('restoring over other pages throws nothing away', async () => {
  const book = await journal();
  await book.put('entry/2026-12-20', { text: 'Written after the download', mood: 2 });
  await book.put('day/2026-12-20', { done: { x: { title: 'New' } } });
  await book.put('entry/2026-12-21', { text: 'The same' });
  const found = { made: MADE, pages: [['entry/2026-12-20', { text: 'From the file', mood: 5, habits: { h: true } }], ['day/2026-12-20', { done: { y: { title: 'Old' } }, settled: true }], ['entry/2026-12-21', { text: 'The same' }], ['entry/2026-12-22', { text: 'Only in the file' }]] };
  const plan = changesFrom(found, book.get);
  assert.deepEqual([plan.added, plan.both, plan.fuller], [1, 1, 1]);
  for (const [key, value] of plan.pages) await book.put(key, value);
  const page = book.get('entry/2026-12-20');
  assert.deepEqual([page.text, page.mood, page.habits, page.also.map((x) => [x.text, x.at])], ['Written after the download', 2, { h: true }, [['From the file', MADE]]]);
  assert.deepEqual(Object.keys(book.get('day/2026-12-20').done).sort(), ['x', 'y']);
  assert.deepEqual(changesFrom(found, book.get).pages, [], 'and doing it twice adds nothing more');
});

test('to-dos you finished since the download stay finished', () => {
  const now = { ...state(), date: '2027-02-01', done: {}, plan: {}, tasks: [{ id: 'c', title: 'New one' }], events: [] };
  const old = { ...state(), date: '2027-02-01', done: {}, plan: {}, tasks: [{ id: 'b', title: 'Buy rice' }, { id: 'd', title: 'Finished in January' }], events: [{ id: 'e', title: 'Odd', link: 'javascript:alert(1)', locked: 'x' }] };
  const both = joined(now, old, new Set(['d']));
  assert.deepEqual(both.tasks.map((t) => t.id), ['c', 'b']);
  assert.deepEqual(both.events, [{ id: 'e', title: 'Odd' }]);
});

test('a wrong or damaged file says so', () => {
  const file = asFile({ pages: pages(), state: state(), today: TODAY }).join('');
  const says = (text, words) => assert.throws(() => readFile(text), (error) => error instanceof Unreadable && words.test(error.message));
  says('<html>My recipes</html>', /isn't a file from Araw/);
  says('', /isn't a file from Araw/);
  says(file.slice(0, -400), /isn't complete/);
  says(file.replace('"format"', '"format'), /damaged/);
  says(file.replace('"version":1', '"version":9'), /newer Araw/);
  const odd = readFile(file.replace('"pages":[', '"pages":[["google/key",{"x":1}],["entry/2026-12-29","text"],7,'));
  assert.ok(odd.pages.every(([key, value]) => /^(day|entry|habit)\//.test(key) && typeof value === 'object'));
});
