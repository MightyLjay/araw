// The message at the bottom of the page. A few stand-ins play the browser.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { listen, toast } from '../public/js/toast.js';

function page(t) {
  const thing = (tag, more = {}) => {
    const el = {
      tag, dataset: {}, on: {}, children: [], shown: false, isConnected: true, focused: 0,
      setAttribute() {}, append(...x) { this.children.push(...x); }, replaceChildren(...x) { this.children = x; }, matches: () => false,
      addEventListener(name, f) { this.on[name] = f; }, focus() { this.focused++; doc.activeElement = this; }, contains(x) { return x === this || this.children.includes(x); }, ...more,
    };
    el.classList = { add: () => { el.shown = true; }, remove: () => { el.shown = false; } };
    return el;
  };
  const box = thing('div');
  const doc = { body: thing('body'), getElementById: () => box, createElement: (tag) => thing(tag), querySelector: () => null };
  doc.activeElement = doc.body;
  const keys = {};
  for (const [name, value] of Object.entries({ document: doc, matchMedia: () => ({ matches: true }), addEventListener: (what, f) => { keys[what] = f; } })) {
    globalThis[name] = value;
    t.after(() => { delete globalThis[name]; });
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  listen();
  const press = (key, over = {}, target = {}) => { let stopped = false; keys.keydown({ key, ctrlKey: true, target: { closest: () => null, ...target }, preventDefault: () => { stopped = true; }, ...over }); return stopped; };
  return { box, doc, thing, press };
}

test('the message goes away by itself, but not while you are on its Undo', (t) => {
  const { box, doc } = page(t);
  toast('Removed “Gym”', () => {});
  t.mock.timers.tick(5900);
  assert.equal(box.shown, true);
  doc.activeElement = box.children[1];
  t.mock.timers.tick(20000);
  assert.equal(box.shown, true, 'the keyboard is on it');
  doc.activeElement = doc.body;
  t.mock.timers.tick(6000);
  assert.equal(box.shown, false);
});

test('pressing Undo leaves the keyboard where you type, so the message stays under your finger', (t) => {
  const { box } = page(t);
  let stopped = false;
  box.on.mousedown({ preventDefault: () => { stopped = true; } });
  assert.equal(stopped, true);
});

test('Undo gives the keyboard back', (t) => {
  const { box, thing } = page(t);
  const before = thing('button');
  let undone = 0;
  toast('Removed “Gym”', () => { undone++; });
  box.on.focusin({ relatedTarget: before });
  box.children[1].on.click();
  assert.deepEqual([undone, before.focused, box.shown], [1, 1, false]);
});

test('Ctrl+Z undoes while the message is there, but not in a text field', (t) => {
  const { box, press } = page(t);
  let undone = 0;
  toast('Removed “Gym”', () => { undone++; });
  assert.equal(press('z', {}, { closest: () => ({}) }), false, 'typing has its own undo');
  assert.equal(press('z', { shiftKey: true }), false);
  assert.equal(press(undefined), false, 'filling in a form by itself sends keys without a name');
  assert.equal(press('z'), true);
  assert.equal(press('z'), false, 'only once');
  assert.deepEqual([undone, box.shown], [1, false]);
  toast('Saved');
  assert.equal(press('z'), false, 'nothing to undo');
});

test('every script the page needs at once is asked for right away, and the rest waits', () => {
  const read = (path) => readFileSync(new URL(`../public/${path}`, import.meta.url), 'utf8');
  const html = read('index.html');
  const asked = (f) => html.includes(`<link rel="modulepreload" href="js/${f}">`) || html.includes(`<script src="js/${f}"></script>`);
  const reach = (from, pattern, found = new Set()) => { for (const [, f] of read(`js/${from}`).matchAll(pattern)) if (!found.has(f)) { found.add(f); reach(f, pattern, found); } return found; };
  const atOnce = reach('main.js', /^(?:import|export)[^'"]*from '\.\/([\w.-]+)'/gm);
  assert.deepEqual([...atOnce].filter((f) => !asked(f)), [], 'these are needed at once');
  const later = readdirSync(new URL('../public/js/', import.meta.url)).filter((f) => !['main.js', 'first.js'].includes(f) && !atOnce.has(f));
  assert.deepEqual(later.filter(asked), [], 'these can wait');
  const ever = new Set(['main.js', 'gympage.js'].flatMap((start) => [start, ...reach(start, /(?:from|import\() ?'\.\/([\w.-]+)'/g)])); // each page starts with one
  assert.deepEqual(later.filter((f) => !ever.has(f)), [], 'nothing uses these');
});
