// Looking back at a day, and finding times tomorrow for what is left.
import assert from 'node:assert/strict';
import test from 'node:test';
import { briefing, plain } from '../public/js/briefing.js';
import * as sample from '../public/js/data.js';
import { fitTomorrow, lookBack } from '../public/js/evening.js';
import { onDay } from '../public/js/events.js';
import { at } from '../public/js/time.js';

const today = '2026-12-29';
const events = onDay(sample.calendar(today), today);
const day = { today, now: at(22), over: true, events, allDay: [], tasks: sample.tasks, done: {}, emails: sample.emails, answered: {} };

test('each event that is over becomes a star, in the order of the day', () => {
  const { title, stars, told } = lookBack(day);
  assert.equal(title, 'That was Tuesday.');
  assert.deepEqual(stars.map((s) => s.title), sample.events.map((e) => e.title));
  assert.equal(told, 'You got through 5 events. The longest was your shift, 3 hours 30 minutes.');
  assert.deepEqual(lookBack({ ...day, now: at(12, 30), over: false }).stars.map((s) => s.title), ['Data Structures', 'Thesis check-in']);
  assert.equal(lookBack({ ...day, over: false }).title, 'Tuesday so far.');
});

test('to-dos ticked off and emails answered are stars too', () => {
  const { stars, told, left } = lookBack({ ...day, done: { bill: true, plants: true }, answered: { titles: true } });
  assert.equal(stars.length, 8);
  assert.match(told, /^You got through 5 events, 2 to-dos and 1 email\./);
  assert.deepEqual(left.map((t) => t.id), ['lab', 'forms', 'quiz', 'resume']);
});

test('a to-do done in its place on the calendar is one star, not two', () => {
  const focus = { id: 'own-1', kind: 'focus', title: 'Pay the internet bill', start: at(14), end: at(14, 10), task: 'bill' };
  const { stars } = lookBack({ ...day, events: [...events, focus], done: { bill: true } });
  assert.equal(stars.filter((s) => s.title === 'Pay the internet bill').length, 1);
});

test('a very full day shows the first stars and counts the rest', () => {
  const many = Array.from({ length: 14 }, (_, i) => ({ id: `e${i}`, kind: 'work', title: `Call ${i}`, start: at(6 + i), end: at(6 + i, 30) }));
  const { stars, more } = lookBack({ ...day, events: many });
  assert.equal(stars.length + more, 14);
  assert.ok(stars.length <= 9);
});

test('an empty day, and one without its calendar, say so', () => {
  const empty = { ...day, events: [], tasks: [], emails: [] };
  assert.equal(lookBack(empty).told, 'Nothing on the calendar, and nothing is ticked off yet.');
  assert.match(lookBack({ ...empty, blind: ['Reading…'] }).told, /^Your calendar isn't here/);
  assert.deepEqual(lookBack(empty).stars, []);
});

test('what already has a time is not left over', () => {
  const tasks = [{ ...sample.tasks[0], at: { date: '2026-12-30', start: 600 } }, sample.tasks[1]];
  assert.deepEqual(lookBack({ ...day, tasks }).left.map((t) => t.id), ['bill']);
});

test('times tomorrow start at eight, never overlap, and leave out what has no room', () => {
  const tomorrow = onDay(sample.calendar(today), '2026-12-30');
  const times = fitTomorrow(sample.tasks, tomorrow);
  assert.equal(times.size, sample.tasks.length);
  const taken = [...tomorrow.map((e) => [e.start, e.end]), ...sample.tasks.map((t) => [times.get(t.id), times.get(t.id) + t.minutes])].sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < taken.length; i++) assert.ok(taken[i][0] >= taken[i - 1][1], JSON.stringify(taken));
  assert.ok([...times.values()].every((t) => t >= at(8)));
  assert.equal(fitTomorrow(sample.tasks, [{ id: 'x', start: 0, end: 1440 }]).size, 0);
  assert.equal(fitTomorrow([], tomorrow).size, 0);
});

test('the briefing offers the look back from sunset on, and not before', () => {
  const said = (now) => briefing({ ...day, plan: {}, rains: [], now, sunset: sample.sunset }).sentences.map(plain).includes('Look back at today.');
  assert.equal(said(sample.sunset - 5), false);
  assert.equal(said(sample.sunset), true);
  assert.equal(said(at(23)), true);
});
