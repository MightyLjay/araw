// What a redraw does with the keyboard. The page itself needs a browser, so these are stand-ins.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canTake } from '../public/js/dom.js';

const thing = (kind, key, folded = false) => ({
  dataset: { key }, matches: (what) => what === kind, closest: () => (folded ? {} : null),
});

test('the keyboard never goes to something that is folded away', () => {
  const held = thing('button', 'a');
  assert.equal(canTake(thing('button', 'b'), held), true);
  assert.equal(canTake(thing('button', 'b', true), held), false);
  assert.equal(canTake(thing('summary', 'b', true), held), true, 'the line that unfolds it is still there');
});

test('a text field gets the keyboard back, but never takes it by itself', () => {
  const field = thing('[type="text"]', 'new-step');
  assert.equal(canTake(field, field), true);
  assert.equal(canTake(field, thing('button', 'a')), false);
});
