// What is remembered of a day.
import assert from 'node:assert/strict';
import test from 'node:test';
import { eventsOn, fillIn, recordOf, weatherOf } from '../public/js/record.js';

const MONDAY = '2026-12-28';
const essay = { id: 'own-1', title: 'Essay', minutes: 90 };
const gym = { id: 'own-2', title: 'Gym', minutes: 60 };
const lunch = { id: 'g1', google: true, title: 'Lunch', kind: 'personal', date: MONDAY, start: 720, end: 780, place: 'Canteen', note: 'Bring the money', link: 'https://calendar.google.com/x', guests: 3 };
const sky = { high: 31, sunrise: 380, sunset: 1055, rains: [{ start: 840, end: 960, extra: 1 }] };

test('a record holds what you would want to read back, and nothing private from Google', () => {
  const events = eventsOn([lunch, { id: 'trip', title: 'Trip', allDay: true, date: '2026-12-26', last: MONDAY }, { ...lunch, id: 'other', date: '2026-12-29' }], MONDAY);
  const day = recordOf({ tasks: [essay, gym], done: { 'own-1': true }, plan: { 'own-2': 600 }, events, weather: weatherOf(sky), now: 1230 });
  assert.deepEqual(day, {
    done: { 'own-1': { title: 'Essay', minutes: 90, at: 1230 } },
    plan: { 'own-2': { title: 'Gym', start: 600, minutes: 60 } },
    events: [{ id: 'trip', title: 'Trip', allDay: true }, { id: 'g1', title: 'Lunch', kind: 'personal', start: 720, end: 780, place: 'Canteen' }],
    weather: { high: 31, sunrise: 380, sunset: 1055, rains: [{ start: 840, end: 960 }] },
  });
});

test('the record goes on from what it said before', () => {
  const before = { done: { 'own-1': { title: 'Essay', minutes: 90, at: 600 } }, events: [{ id: 'g1', title: 'Lunch' }], weather: { high: 30 } };
  const next = recordOf({ tasks: [essay, gym], done: { 'own-1': true, 'own-2': true }, plan: {}, own: [{ id: 'own-e', title: 'Call' }], now: 700 }, before);
  assert.deepEqual([next.done['own-1'].at, next.done['own-2'].at], [600, 700], 'when each was ticked');
  assert.deepEqual(next.events.map((e) => e.id), ['g1', 'own-e'], "Google can't be read right now, so what was known stays");
  assert.equal(next.weather.high, 30);
  assert.deepEqual(recordOf({ tasks: [essay], done: {}, plan: {}, events: [], now: 700 }, before), { weather: { high: 30 } }, 'un-ticked, and the event is gone');
});

test('days gone by are filled in from what the clean-up left', () => {
  const at = (day, hour) => new Date(2026, 11, day, hour).getTime();
  const items = {
    'task/own-1': { value: essay, at: 1 }, 'task/own-2': { value: gym, at: 1 }, 'task/own-3': { gone: true, at: 1 },
    [`done/${MONDAY}/own-1`]: { value: true, at: at(28, 20) }, [`plan/${MONDAY}/own-2`]: { value: 600, at: at(28, 8) },
    [`done/${MONDAY}/own-3`]: { value: true, at: 1 }, 'done/2026-12-27/own-2': { gone: true, at: 1 }, 'done/2026-11-01/own-2': { value: true, at: 1 }, 'done/2026-12-31/own-2': { value: true, at: 1 },
  };
  const none = { items, today: '2026-12-31', days: () => undefined, events: () => undefined, light: () => undefined };
  assert.deepEqual(fillIn(none), { [MONDAY]: { done: { 'own-1': { title: 'Essay', minutes: 90, at: 1200 } }, plan: { 'own-2': { title: 'Gym', start: 600, minutes: 60 } } } });
  // The last day this browser was open, when nobody is signed in.
  const last = { date: '2026-12-29', tasks: [gym], done: { 'own-2': true }, plan: {} };
  assert.deepEqual(fillIn({ ...none, items: {}, last }), { '2026-12-29': { done: { 'own-2': { title: 'Gym', minutes: 60 } } } });
  assert.deepEqual(fillIn({ ...none, items: {}, last: { ...last, date: '2026-12-31' } }), {}, 'today is still going on');
});

test('a day that is over is settled once, and a calendar cleaned up later changes nothing', () => {
  let kept = {};
  const run = (events, light = {}) => { const found = fillIn({ today: '2026-12-31', days: (d) => kept[d], events: (d) => events?.filter((e) => e.date === d).map((e) => ({ id: e.id })), light: (d) => light[d] }); kept = { ...kept, ...found }; return Object.keys(found); };
  kept[MONDAY] = { done: { a: {} }, events: [{ id: 'g1' }, { id: 'moved' }], weather: { high: 29 } };
  assert.deepEqual(run(null), [], 'the calendar is not there to ask');
  assert.deepEqual(run([lunch, { id: 'x', date: '2026-12-20' }], { [MONDAY]: sky, '2026-12-19': sky }), [MONDAY, '2026-12-20'].sort());
  assert.deepEqual(kept[MONDAY].events, [{ id: 'g1' }]);
  assert.deepEqual([kept[MONDAY].weather.high, kept[MONDAY].weather.final, kept[MONDAY].done], [31, true, { a: {} }]);
  assert.equal(kept['2026-12-19'], undefined, 'nothing happened that Araw knows of');
  assert.deepEqual(run([]), [], 'and that was it');
  assert.deepEqual(kept[MONDAY].events, [{ id: 'g1' }]);
});
