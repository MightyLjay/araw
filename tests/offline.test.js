import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { LATER } from '../public/js/offline.js';

const code = (file) => readFileSync(new URL(`../public/js/${file}`, import.meta.url), 'utf8');
const found = (file, pattern) => [...code(file).matchAll(pattern)].map((match) => match[1]);
/** A file with everything it imports at its top, and what those import. */
function whole(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const next of found(file, /^(?:import|export)\b[^;'"()]*'\.\/([\w-]+\.js)'/gm)) whole(next, seen);
  return seen;
}

test('everything that is fetched later is kept for when there is no connection', () => {
  const first = whole('main.js');
  const all = new Set(first);
  for (const file of all) for (const asked of found(file, /import\('\.\/([\w-]+\.js)'\)/g)) for (const part of whole(asked)) all.add(part);
  const later = [...all].filter((file) => !first.has(file)).map((file) => `js/${file}`);
  assert.ok(later.includes('js/daypage.js') && later.includes('js/safe.js'), 'the search for imports still works');
  assert.deepEqual([...LATER].sort(), ['journal.css', ...later].sort());
});

test('every file kept for later is there, because one that is missing would keep none of them', () => {
  for (const file of LATER) assert.ok(existsSync(new URL(`../public/${file}`, import.meta.url)), file);
});

test('the first visit keeps the page itself, also when sw.js takes over at once', async () => {
  const kept = [];
  const worker = { controller: null, async register() { this.controller = {}; } };
  const had = ['navigator', 'location', 'document', 'caches', 'performance', 'setTimeout'].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const stand = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  try {
    stand('navigator', { serviceWorker: worker });
    stand('location', new URL('https://araw.example/'));
    stand('document', { readyState: 'complete' });
    stand('caches', { open: async () => ({ addAll: async (list) => { kept.push(...list); } }) });
    stand('performance', { getEntriesByType: () => [{ name: 'https://araw.example/js/main.js' }, { name: 'https://araw.example/api/me' }] });
    stand('setTimeout', (run) => run());
    const { keepForLater } = await import('../public/js/offline.js');
    await keepForLater();
    for (const file of ['', 'js/main.js', 'js/daypage.js', 'journal.css']) assert.ok(kept.includes(`https://araw.example/${file}`), file || 'the page');
    assert.ok(!kept.some((name) => name.includes('/api/')), 'nothing the server says about you');
    kept.length = 0;
    await keepForLater(); // a second visit: only the later files are asked for again
    assert.equal(kept.length, LATER.length);
  } finally {
    for (const [name, was] of had) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name];
  }
});
