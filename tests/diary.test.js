// The journal's place in the page: what is written down of today, and the pages you write.
import assert from 'node:assert/strict';
import test from 'node:test';
import { calendar } from '../public/js/data.js';
import { daysBetween, shift, weekday } from '../public/js/dates.js';
import { rowsOf } from '../public/js/daypage.js';
import { createDiary } from '../public/js/diary.js';
import { eventsOn } from '../public/js/record.js';
import { memories } from '../public/js/memories.js';
import { openShelf } from '../public/js/shelf.js';
import { pretendIndexedDB } from './stand-in-shelf.js';

const TODAY = '2026-12-29'; // a Tuesday
async function open(t, { of = 'mine', db = pretendIndexedDB(), today = TODAY, state = {} } = {}) {
  const at = { today, mode: of, tasks: [{ id: 'a', title: 'Essay', minutes: 60 }], done: {}, plan: {}, events: [], now: 600, past: null, ...state };
  const shelf = await openShelf({ indexedDB: db, Channel: null });
  const changed = [];
  const diary = await createDiary({
    of, mode: () => at.mode, today: () => at.today, shelf: async () => shelf, day: () => ({ ...at, weather: { high: 30 } }), past: () => at.past,
    about: (date) => ({ events: eventsOn(at.events, date), light: { high: 28, sunrise: 360, sunset: 1050, rains: [] } }),
    changed: (keys) => changed.push(...keys), wrote() {},
  });
  return { at, db, diary, changed };
}

test('today is written down once for every change here, and not when only the time went by', async (t) => {
  const { at, diary, changed } = await open(t);
  diary.writeDown();
  at.now = 700;
  diary.writeDown();
  assert.deepEqual(changed, [`day/${TODAY}`]);
  at.done = { a: true };
  diary.writeDown();
  at.now = 800;
  diary.writeDown();
  assert.equal(diary.record(TODAY).done.a.at, 700, 'the minute it was ticked');
  // Another device added something. Without a change here, it is left alone.
  await diary.book.put(`day/${TODAY}`, { ...diary.book.get(`day/${TODAY}`), done: { a: { title: 'Essay', at: 700 }, b: { title: 'From the phone', at: 710 } } });
  diary.writeDown();
  assert.ok(diary.book.get(`day/${TODAY}`).done.b);
  // While the sample is on screen, your own day is not touched.
  at.mode = 'sample';
  at.done = {};
  diary.writeDown();
  assert.ok(diary.book.get(`day/${TODAY}`).done.a);
});

test('a page you were typing on is put together with what arrived in the meantime', async (t) => {
  const { diary } = await open(t);
  const began = undefined;
  await diary.write(TODAY, { text: 'Hello' }, began);
  const seen = diary.entry(TODAY);
  await diary.book.put(`entry/${TODAY}`, { text: 'Hello', mood: 4 }); // from another device
  await diary.write(TODAY, { ...seen, text: 'Hello there' }, seen);
  assert.deepEqual(diary.entry(TODAY), { text: 'Hello there', mood: 4 });
  await diary.book.put(`entry/${TODAY}`, { text: 'Hello from the phone', mood: 4 });
  await diary.write(TODAY, { text: 'Hello from the laptop' }, { text: 'Hello there', mood: 4 });
  const both = diary.entry(TODAY);
  assert.deepEqual([both.text, both.also.map((x) => x.text)], ['Hello from the laptop', ['Hello from the phone']]);
  assert.equal(diary.written(TODAY), true);
  await diary.write(TODAY, { text: '' }, both);
  assert.deepEqual([diary.entry(TODAY), diary.written(TODAY)], [undefined, false], 'an empty page is no page');
});

test('a day is shown from its record, or from the calendar when there is none', async (t) => {
  const { at, diary } = await open(t);
  at.events = [{ id: 'x', title: 'Dentist', kind: 'personal', date: '2026-12-31', start: 600, end: 660 }, { id: 'y', title: 'Old', date: '2026-12-20', start: 60, end: 90 }];
  assert.deepEqual([diary.record('2026-12-31').events[0].title, diary.record('2026-12-20').events[0].title, diary.record('2026-12-31').weather.high], ['Dentist', 'Old', 28]);
  await diary.book.put('day/2026-12-20', { events: [{ id: 'z', title: 'What it really was' }], settled: true, weather: { high: 33 } });
  assert.deepEqual([diary.record('2026-12-20').events[0].title, diary.record('2026-12-20').weather.high], ['What it really was', 33]);
});

test('the rows of a day are in the order it went', () => {
  const day = { done: { a: { title: 'Essay', at: 700, minutes: 60 }, s: { title: 'Draw the map', at: 800, step: true } }, plan: { a: { title: 'Essay', start: 650 }, b: { title: 'Gym', start: 720 }, c: { title: 'Read', start: 900 } }, events: [{ id: 'e', title: 'Class', start: 540, end: 600, place: 'Room 4' }, { id: 'w', title: 'Trip', allDay: true }] };
  assert.deepEqual(rowsOf(day, 800).map((r) => [r.title, r.about]), [['Trip', ''], ['Class', 'Room 4, until 10:00 am'], ['Essay', 'Done'], ['Gym', 'Planned, not done'], ['Draw the map', 'Project step, done'], ['Read', 'Planned']]);
  assert.deepEqual(rowsOf({}, 0), []);
});

test("the sample's journal is about the days in the sample's calendar", () => {
  const all = memories(TODAY);
  const days = Object.keys(all).filter((key) => !key.startsWith('habit/')).map((key) => key.split('/')[1]);
  assert.ok(days.every((date) => date < TODAY));
  assert.ok(Object.values(all).filter((page) => page.text).length > 15);
  for (const [key, page] of Object.entries(all)) {
    if (!page.done) continue;
    const date = key.slice(4);
    assert.deepEqual(page.events, eventsOn(calendar(TODAY), date));
    assert.ok(daysBetween(date, TODAY) < 40);
    for (const { at, title } of Object.values(page.done)) assert.ok(at >= 360 && at < 1380 && !page.events.some((e) => e.start < at && at < e.end && !/barangay|Ask three/.test(title)), `${title} is ticked during an event on ${date}`);
  }
  assert.match(all[`entry/${shift(TODAY, -8)}`].text, /Movie with Bea/);
  assert.equal(weekday(shift(TODAY, -8)), 1);
});

test('what a visitor writes in the sample moves along with its week, and starting over brings the first pages back', async (t) => {
  const { diary, db } = await open(t, { of: 'sample' });
  const monday = shift(TODAY, -1);
  assert.match(diary.entry(monday).text, /heap/);
  await diary.write(monday, { text: 'I was here' }, diary.entry(monday));
  await diary.write(shift(TODAY, -2), {}, diary.entry(shift(TODAY, -2)));
  await diary.putHabit('mine', { name: 'Sing', made: monday });
  const later = await open(t, { of: 'sample', db, today: shift(TODAY, 14) });
  assert.deepEqual(later.diary.habits().map(([, x]) => [x.name, x.made]).find(([name]) => name === 'Sing'), ['Sing', shift(monday, 14)]);
  assert.equal(later.diary.entry(shift(monday, 14)).text, 'I was here');
  assert.equal(later.diary.entry(shift(TODAY, 12)), undefined, 'an emptied page stays empty');
  assert.ok(!later.diary.book.all('entry').some(([date]) => date === shift(TODAY, 12)));
  await later.diary.startOver();
  assert.match(later.diary.entry(shift(monday, 14)).text, /heap/);
  assert.match(later.diary.entry(shift(TODAY, 12)).text, /sinigang/);
});

test('a change that comes in just after the lock closed waits, and joins the page', async (t) => {
  const { diary } = await open(t);
  const page = `entry/${TODAY}`;
  await diary.write(TODAY, { text: 'Precious words' });
  assert.equal(await diary.safe.turnOn('four green mangoes singing'), true);
  await diary.safe.close();
  const shut = diary.entry(TODAY);
  await diary.write(TODAY, { ...shut, mood: 4 }, shut);
  assert.equal('locked' in diary.book.get(page).others[0].page, false);
  assert.equal(await diary.safe.open('four green mangoes singing'), true);
  await diary.safe.idle();
  assert.deepEqual(diary.entry(TODAY), { text: 'Precious words', mood: 4 });
});
