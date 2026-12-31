// Finding a day again: by its date, by its words, and on the same date later.
import assert from 'node:assert/strict';
import test from 'node:test';
import { shift } from '../public/js/dates.js';
import { memories } from '../public/js/memories.js';
import { daysIn, onThisDay, searchDays } from '../public/js/recall.js';

const TODAY = '2026-12-29'; // a Tuesday
const all = memories(TODAY);
const of = (kind) => Object.entries(all).filter(([key]) => key.startsWith(`${kind}/`)).map(([key, page]) => [key.split('/')[1], page]);
const search = (query, more = {}) => searchDays(query, { entries: of('entry'), records: of('day'), today: TODAY, ...more }).found;

test('a date typed in many ways opens its day', () => {
  const meant = {
    yesterday: ['2026-12-28'], today: [TODAY], Tomorrow: ['2026-12-30'], 'Dec 24': ['2026-12-24', '2027-12-24'], '24 dec': ['2026-12-24', '2027-12-24'], 'December 24, 2025': ['2025-12-24'], '24th of December 2025': ['2025-12-24'],
    'jan 5': ['2027-01-05', '2026-01-05'], 'sept 1st': ['2026-09-01', '2027-09-01'], monday: ['2026-12-28', '2027-01-04'], fri: ['2026-12-25', '2027-01-01'], 'last friday': ['2026-12-25'], 'next friday': ['2027-01-01'], tuesday: [TODAY, '2026-12-22'],
    '3 days ago': ['2026-12-26'], 'a week ago': ['2026-12-22'], 'two months ago': ['2026-10-29'], 'a year ago': ['2025-12-29'], '2025-02-28': ['2025-02-28'], 'feb 29 2024': ['2024-02-29'], 'open dec 24 2020': ['2020-12-24'],
  };
  for (const [typed, days] of Object.entries(meant)) assert.deepEqual(daysIn(typed, TODAY), days, typed);
  for (const typed of ['', 'dec', 'december', 'de 24', 'dec 32', 'feb 30 2025', 'feb 29 2025', '2025-13-01', 'dec 24 lunch', 'mon amour', 'sunday lunch', '24', 'marc', 'sat with chapter', 'ago', '0 days ago']) assert.deepEqual(daysIn(typed, TODAY), [], typed);
});

test('it finds a page by any of its words, newest first, with the words around it', () => {
  const [first, ...rest] = search('whiteboard mark');
  assert.deepEqual([first.date, first.title, rest.length], ['2026-12-28', 'Monday, December 28', 0]);
  assert.match(first.detail.join('|'), /^….*with a \|whiteboard\| marker/);
  const lola = search('lola').filter((r) => r.kind === 'page').map((r) => r.date);
  assert.ok(lola.length >= 4);
  assert.deepEqual(lola, lola.toSorted().reverse());
  assert.deepEqual(search('window heap library').map((r) => r.date), ['2026-12-28'], 'in any order');
  assert.equal(search('card')[0].title.includes('2025') || search('cards').length > 0, true);
  for (const typed of ['', 'z', 'zzzz', 'hiteboard', '.*(', 'whiteboard zebra']) assert.deepEqual(search(typed), [], typed);
});

test('accents and other languages are found, and the marked word is the one on the page', () => {
  const entries = [['2026-12-01', { text: `${'Long before it. '.repeat(9)}Kumain ng HALÒ-halò sa Peñafrancia\n\nat 日本語の本 🌅 한국 na.` }], ['2026-12-02', { text: 'x', also: [{ id: '1', text: 'Only in the other version' }] }]];
  const word = (query) => search(query, { entries, records: [] })[0]?.detail[1];
  assert.deepEqual(['halo', 'penafrancia', 'PEÑA', '本語', '한국', 'version'].map(word), ['HALÒ', 'Peñafrancia', 'Peña', '本語', '한국', 'version']);
  assert.ok(!search('halo', { entries, records: [] })[0].detail.join('').includes('\n'));
});

test('what you did and went to is listed once, with the last time', () => {
  const laundry = search('laundry');
  assert.deepEqual(laundry.map((r) => [r.title, r.kind, r.date, r.detail]), [['Laundry', 'did', '2026-12-26', 'Done on Saturday, December 26, and 1 day before']]);
  const [movie] = search('movie bea').filter((r) => r.kind !== 'page');
  assert.deepEqual([movie.date, movie.title], [shift(TODAY, -8), 'Movie with Bea']);
  assert.match(movie.detail, /^Monday, December 21, 7:00 pm, Cinema 2$/);
  assert.ok(search('cinema').some((r) => r.title === 'Movie with Bea'), 'by its place');
  assert.deepEqual(search('dentist', { records: [[TODAY, { done: { a: { title: 'Dentist' } } }]] }), [], 'today is searched elsewhere');
});

test('ten years of pages are searched quickly', () => {
  const entries = Array.from({ length: 3650 }, (_, i) => [shift(TODAY, -i), { text: `Day ${i}. ${'Something ordinary happened, and then something else. '.repeat(18)}` }]);
  const records = entries.map(([date], i) => [date, { done: { a: { title: `Task ${i}` }, b: { title: 'Laundry' } }, events: [{ id: 'e', title: 'Class', start: 540, end: 600 }] }]);
  const time = (words) => { const start = performance.now(); const { all, found } = searchDays(words, { entries, records, today: TODAY }); assert.deepEqual([all, found.length], [3650, 30]); return performance.now() - start; };
  const first = time('ordinary');
  assert.ok(time('ordinary') < 400 && first < 1500, 'under 0.4 seconds, and a little more the first time');
});

test('"On this day" looks a month and any number of years back', () => {
  const pages = { '2026-11-29': 'A month', '2025-12-29': 'One year', '2023-12-29': 'Three years', '2025-12-28': 'Not this one' };
  const found = (date) => onThisDay(date, Object.keys(pages), (d) => pages[d] && { text: pages[d] }).map((x) => [x.when, x.text]);
  assert.deepEqual(found(TODAY), [['A month before', 'A month'], ['A year before', 'One year'], ['3 years before', 'Three years']]);
  assert.deepEqual(found('2026-06-01'), []);
  assert.deepEqual(onThisDay(TODAY, [], () => undefined), []);
  assert.equal(onThisDay('2028-02-29', ['2027-02-28'], (d) => (d === '2027-02-28' ? { text: 'x' } : undefined)).length, 1, 'a leap day has the day before it in other years');
  assert.equal(onThisDay(TODAY, of('entry').map(([date]) => date), (d) => all[`entry/${d}`]).length, 2, 'the sample has some');
});

test('a day that had the same thing twice counts once', () => {
  const gym = (id) => ({ id, title: 'Gym', start: 600, end: 660, kind: 'personal' });
  const { found } = searchDays('gym', { entries: [], records: [['2026-12-20', { events: [gym('a'), gym('b')] }], ['2026-12-27', { events: [gym('c')] }]], today: TODAY });
  assert.deepEqual(found.map((r) => [r.date, r.detail]), [['2026-12-27', 'Sunday, December 27, 10:00 am, and 1 day before']]);
});
