// The tour runs on the real page, so what it points at has to be there.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { typeOut } from '../public/js/tour.js';

const read = (name) => readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');

test('everything the tour points at or scrolls to is on the page', () => {
  const main = read('js/main.js');
  const tour = main.slice(main.indexOf('const tour = createTour'), main.indexOf("$('start-tour')"));
  const ids = [...tour.matchAll(/(?:spot|scroll): '([\w-]+)'/g)].map((m) => m[1]);
  assert.ok(ids.length >= 8);
  for (const id of new Set(ids)) assert.ok(read('index.html').includes(`id="${id}"`), id);
});

test('words are typed one letter at a time, and stop when the visitor moves on', async () => {
  const seen = [];
  await typeOut('7pm', (words) => seen.push(words), () => true, 0);
  assert.deepEqual(seen, ['7', '7p', '7pm']);
  const cut = [];
  await typeOut('Dentist', (words) => cut.push(words), () => cut.length < 3, 0);
  assert.deepEqual(cut, ['D', 'De', 'Den']);
});
