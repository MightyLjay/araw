// Looking back at a week or a month: what is counted, and what is said about it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { shift } from '../public/js/dates.js';
import { daysOf, longAgo, lookOver, SKIES, tell } from '../public/js/lookback.js';
import { memories } from '../public/js/memories.js';

const TODAY = '2026-12-29'; // a Tuesday
const all = memories(TODAY);
const habits = Object.entries(all).filter(([key]) => key.startsWith('habit/')).map(([key, x]) => [key.slice(6), x]);
const sample = (span, date) => lookOver(daysOf(span, date), { record: (d) => all[`day/${d}`], entry: (d) => all[`entry/${d}`], habits, today: TODAY, now: 460 });
const over = (pages, more = {}) => { const dates = daysOf('week', '2026-12-21'); return lookOver(dates, { record: (d) => pages[d]?.day, entry: (d) => pages[d]?.entry, habits: [], today: TODAY, ...more }); };

test('a week and a month have the right days', () => {
  assert.deepEqual([daysOf('week', TODAY)[0], daysOf('week', TODAY, 0)[0], daysOf('week', TODAY).length], ['2026-12-28', '2026-12-27', 7]);
  assert.deepEqual([daysOf('month', '2028-02-10').length, daysOf('month', '2028-02-10')[0], daysOf('month', TODAY).at(-1)], [29, '2028-02-01', '2026-12-31']);
});

test('the sample weeks are told as they were', () => {
  const last = sample('week', '2026-12-22');
  assert.deepEqual([last.past.length, last.wrote.length, last.finished.length, last.soFar], [7, 6, 13, false]);
  const text = tell(last, 'week').join(' ');
  assert.match(text, /^It was a bright week\. /);
  assert.match(text, /You wrote on 6 of 7 days\./);
  assert.match(text, /You finished 13 to-dos\./);
  assert.match(text, /It rained on 3 days\./);
  const now = sample('week', TODAY);
  assert.deepEqual([now.soFar, now.past.length, now.days.filter((d) => d.ahead).length], [true, 2, 5]);
  assert.equal(tell(sample('week', '2027-01-11'), 'week').length, 0, 'nothing is said about days to come');
});

test('a night that goes on after midnight counts once, and rain only once it came', () => {
  const night = { '2026-12-22': { day: { events: [{ id: 'n', title: 'Night shift', kind: 'work', start: 1320, end: 1560 }] } }, '2026-12-23': { day: { events: [{ id: 'n', title: 'Night shift', kind: 'work', start: 0, end: 120 }] } } };
  assert.deepEqual(over(night).time, [['work', 240]]);
  const rain = (now) => lookOver([TODAY], { record: () => ({ weather: { high: 30, rains: [{ start: 960, end: 1140 }] } }), entry: () => undefined, habits: [], today: TODAY, now }).past[0].rain;
  assert.deepEqual([rain(460), rain(1000)], [false, true]);
});

test('how long ago a week or a month was', () => {
  const months = ['2026-11-01', '2026-10-01', '2026-02-01', '2025-12-01', '2025-01-01'].map((from) => longAgo('month', from, '2026-12-31'));
  assert.deepEqual(months, ['Last month.', '2 months ago.', '10 months ago.', '12 months ago.', '23 months ago.']);
  assert.deepEqual(['2026-12-21', '2026-12-14'].map((from) => longAgo('week', from, TODAY)), ['Last week.', '2 weeks ago.']);
});

test('the sentences only say what is true', () => {
  const day = (mood, more = {}) => ({ entry: { mood, ...more } });
  const say = (pages, more) => tell(over(pages, more), 'week').join(' ');
  assert.equal(say({}), '');
  assert.equal(say({ '2026-12-22': day(1) }), 'Tuesday was stormy.');
  assert.equal(say({ '2026-12-22': day(1), '2026-12-23': day(5), '2026-12-24': day(4) }), 'It was a cloudy week. Wednesday was sunny, and Tuesday was the hardest.');
  assert.equal(say({ '2026-12-22': day(2), '2026-12-23': day(2) }), 'It was a rainy week.', 'two that were as hard are not named');
  assert.equal(say({ '2026-12-22': day(5), '2026-12-23': day(5) }), 'It was a sunny week.');
  assert.match(say({ '2026-12-22': day(3, { text: 'a' }) }), /You wrote on 1 of 7 days\./);
  assert.match(say(Object.fromEntries(daysOf('week', '2026-12-21').map((d) => [d, day(undefined, { text: 'x' })]))), /You wrote every day\./);
  const done = (n) => ({ day: { done: Object.fromEntries(Array.from({ length: n }, (_, i) => [i, { title: `t${i}`, at: 600 }])) } });
  assert.match(say({ '2026-12-22': done(1) }), /You finished 1 to-do\./);
  assert.match(say({ '2026-12-22': done(3) }), /You finished 3 to-dos, all of them on Tuesday\./);
  assert.match(say({ '2026-12-22': done(4), '2026-12-23': done(1) }), /You finished 5 to-dos, most of them on Tuesday\./);
  assert.match(say({ '2026-12-22': done(3), '2026-12-23': done(2), '2026-12-24': done(2) }), /You finished 7 to-dos, 3 of them on Tuesday\./);
  assert.match(say({ '2026-12-22': done(3), '2026-12-23': done(3) }), /You finished 6 to-dos\./);
});

test('time on the calendar counts what is over, and whole days do not', () => {
  const events = [{ kind: 'class', start: 540, end: 630 }, { kind: 'work', start: 960, end: 1200 }, { kind: 'personal', allDay: true }, { kind: 'odd', start: 0, end: 60 }];
  const time = (date, now) => Object.fromEntries(lookOver([date], { record: () => ({ events }), entry: () => undefined, habits: [], today: TODAY, now }).time);
  assert.deepEqual(time('2026-12-28'), { work: 240, class: 90, personal: 60 });
  assert.deepEqual(time(TODAY, 700), { class: 90, personal: 60 });
  assert.match(tell(lookOver(['2026-12-28'], { record: () => ({ events }), entry: () => undefined, habits: [], today: TODAY }), 'week').join(' '), /Your calendar took 6\.5 hours, mostly work\./);
});

test('a habit shows the days it was kept, and one from another time is left out', () => {
  const list = [['a', { name: 'Read', made: '2026-12-01' }], ['b', { name: 'Old', made: '2026-01-01', ended: '2026-02-01' }]];
  const found = over({ '2026-12-22': { entry: { habits: { a: true } } }, '2026-12-23': { entry: { habits: { a: true } } } }, { habits: list });
  assert.deepEqual(found.habits.map((x) => [x.name, x.count, Object.keys(x.days).length]), [['Read', 2, 7]]);
  assert.match(tell(found, 'week').join(' '), /“Read” went best, on 2 days\./);
});

test('white words can be read on every sky', () => {
  const part = (c) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const contrast = ([r, g, b]) => 1.05 / (0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b) + 0.05);
  for (const [i, sky] of SKIES.entries()) assert.ok(contrast(sky[0]) >= 4.5 && contrast(sky[1]) >= 4.5, `sky ${i}: ${contrast(sky[0]).toFixed(1)}, ${contrast(sky[1]).toFixed(1)}`);
  assert.equal(shift(TODAY, 0), TODAY);
});

test('workouts are counted, only the ones that were', () => {
  const trained = (counts) => over({}, { trained: (date) => counts[date] ?? 0 });
  assert.deepEqual([{}, { '2026-12-22': 1 }, { '2026-12-22': 1, '2026-12-23': 1 }, { '2026-12-22': 2, '2026-12-24': 1 }].map((counts) => tell(trained(counts), 'week').join(' ')),
    ['', 'You worked out once.', 'You worked out twice.', 'You worked out 3 times.']);
  const now = lookOver(daysOf('week', TODAY), { record: () => undefined, entry: () => undefined, habits: [], today: TODAY, trained: () => 1 });
  assert.equal(now.workouts, 2, 'not the days to come');
});
