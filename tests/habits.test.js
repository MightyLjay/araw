// Mood and habits: which ones a day shows, and that they come along with everything else.
import assert from 'node:assert/strict';
import test from 'node:test';
import { habitsOn, MOODS, MOST_HABITS } from '../public/js/habits.js';
import { merged } from '../public/js/journal.js';
import { memories } from '../public/js/memories.js';

const TODAY = '2026-12-29';

test('a day shows the habits you had then, and any that is ticked', () => {
  const all = [['b', { name: 'Walk', made: '2026-12-10' }], ['a', { name: 'Read', made: '2026-12-10' }], ['c', { name: 'Old', made: '2026-11-01', ended: '2026-12-20' }], ['d', { name: 'New', made: TODAY }]];
  const names = (date, ticked) => habitsOn(all, date, ticked).map((x) => x.name);
  assert.deepEqual(names(TODAY), ['Read', 'Walk', 'New']);
  assert.deepEqual(names('2026-12-22'), ['Read', 'Walk', 'New'], 'a new one can still be ticked for last week');
  assert.deepEqual(names('2026-12-21'), ['Read', 'Walk']);
  assert.deepEqual(names('2026-12-19'), ['Old', 'Read', 'Walk']);
  assert.deepEqual(names('2026-12-20'), ['Read', 'Walk'], 'not from the day it was stopped');
  assert.deepEqual(names('2026-06-01', { d: true }), ['New'], 'what is ticked always shows');
  assert.deepEqual(habitsOn(all, TODAY)[0].id, 'a');
});

test('two devices that tick different habits and choose a mood keep it all', () => {
  const was = { text: 'Hi', habits: { a: true } };
  const [mine, theirs] = [{ value: { text: 'Hi', habits: { a: true, b: true }, mood: 2 }, at: 5 }, { value: { text: 'Hi there', habits: { c: true }, mood: 4 }, at: 9 }];
  assert.deepEqual(merged('entry/2026-12-29', was, mine, theirs), { text: 'Hi there', habits: { b: true, c: true }, mood: 4 }, 'the later mood counts');
  assert.deepEqual(merged('habit/a', { name: 'Read' }, { value: { name: 'Read a page' }, at: 1 }, { value: { name: 'Read', ended: TODAY }, at: 2 }), { name: 'Read', ended: TODAY });
});

test('the sample has moods and habits on most of its days, within the limits', () => {
  const all = memories(TODAY);
  const entries = Object.entries(all).filter(([key]) => key.startsWith('entry/2026-12') || key.startsWith('entry/2027')).map(([, page]) => page);
  const habits = Object.keys(all).filter((key) => key.startsWith('habit/')).map((key) => key.slice(6));
  assert.ok(entries.length >= 20 && habits.length <= MOST_HABITS);
  assert.ok(entries.every((page) => page.mood >= 1 && page.mood <= MOODS.length && Object.keys(page.habits).every((id) => habits.includes(id))));
  assert.equal(new Set(entries.map((page) => page.mood)).size, MOODS.length, 'every sort of weather is there');
});
