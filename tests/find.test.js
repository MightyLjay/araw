// The search window: what it finds, in which order, and what it makes of a time.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as sample from '../public/js/data.js';
import { find, timeIn } from '../public/js/find.js';
import { thingsFrom } from '../public/js/things.js';
import { at, DAY_END, DAY_START } from '../public/js/time.js';

const today = '2026-12-29';
const went = [];
const go = Object.fromEntries(['event', 'task', 'email', 'project'].map((to) => [to, (...about) => went.push([to, ...about])]));
const things = (more = {}) => thingsFrom({
  today, now: at(7, 40), events: sample.calendar(today), tasks: sample.tasks, done: {}, emails: sample.emails, projects: sample.projects,
  mail: Object.entries(sample.mail).flatMap(([tab, list]) => list.map((m) => ({ ...m, tab }))), ...more,
}, go);
const titles = (query, list = things()) => find(query, list).map((t) => t.title);

test('it finds events, to-dos, emails and projects by the start of any word', () => {
  assert.equal(titles('shift')[0], 'Shift at Kanto Coffee');
  assert.equal(titles('lab rep')[0], 'Finish the lab report');
  assert.equal(titles('villa')[0], 'Prof. Villanueva');
  assert.equal(titles('thesis titles')[0], 'Prof. Villanueva', 'by its subject');
  assert.equal(titles('flood')[0], 'Thesis: flood map');
  assert.ok(titles('chapter three').includes('Write chapter three'));
  assert.ok(titles('kanto').length >= 3, 'the shift, an email and a project');
});

test('accents, capitals and the order of words make no difference', () => {
  assert.deepEqual(titles('resume'), titles('RÉSUMÉ'));
  assert.match(titles('resume')[0], /résumé/);
  assert.equal(titles('report lab')[0], 'Finish the lab report');
});

test('every word has to fit, and nonsense finds nothing', () => {
  assert.deepEqual(titles('shift zebra'), []);
  assert.deepEqual(titles('zzz'), []);
  assert.deepEqual(titles('  '), []);
  assert.deepEqual(titles('.*(['), []);
});

test('what repeats is listed once, at its next time', () => {
  const statistics = find('statistics', things()).filter((t) => t.title === 'Statistics');
  assert.equal(statistics.length, 1);
  statistics[0].run();
  const [, event] = went.pop();
  assert.ok(event.date >= today, event.date);
});

test('each result opens the right thing', () => {
  find('villanueva', things())[0].run();
  assert.deepEqual(went.pop(), ['email', sample.emails.find((m) => m.from === 'Prof. Villanueva').id, 'answer']);
  find('bea slides', things())[0].run();
  assert.deepEqual(went.pop(), ['email', 'p1', 'primary']);
  find('film club', things())[0].run();
  assert.equal(went.pop()[0], 'project');
});

test('something ticked off is still found, after what is open', () => {
  const done = { [sample.tasks[0].id]: true };
  const list = things({ done });
  assert.equal(find(sample.tasks[0].title, list)[0].detail, 'Done');
  assert.equal(list.filter((t) => t.icon === 'task').at(-1).detail, 'Done');
});

test('details never show a gap in what is known', () => {
  for (const t of things()) assert.doesNotMatch(`${t.title} ${t.detail}`, /undefined|null|NaN/, t.title);
});

test('a time on its own moves the sun, and anything else does not', () => {
  for (const [typed, t] of [['6pm', at(18)], ['6 PM', at(18)], ['at 6:30 pm', at(18, 30)], ['18:05', at(18, 5)], ['noon', at(12)], ['12pm', at(12)], ['1:30', at(13, 30)], ['6am', at(6)]]) assert.equal(timeIn(typed), t, typed);
  for (const typed of ['', '6', '7 things', '13pm', '25:00', '3am', '12am', '11:30pm', 'dinner 6pm', '6:75', '0pm']) assert.equal(timeIn(typed), null, typed);
  for (let h = 0; h < 24; h++) { const t = timeIn(`${h}:00`); assert.ok(t == null || (t >= DAY_START && t <= DAY_END), String(h)); }
});

test('every sample email has words in it, for the letter beside the list', () => {
  for (const m of [...sample.emails, ...Object.values(sample.mail).flat()]) assert.ok(m.body?.length && m.body.every((line) => line.length > 10), m.id);
});
