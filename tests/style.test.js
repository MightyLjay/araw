// Rules in the stylesheet that are easy to break without noticing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../public/app.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [selector.trim(), body]);

test("today's number keeps its dark ink on the sun, also in a month it isn't part of", () => {
  const ink = rules.find(([selector]) => selector === '.today b')[1];
  assert.match(ink, /background: var\(--sun\)/);
  assert.match(ink, /color: #12204a/);
  const others = rules.filter(([selector, body]) => /\.other\b.*\bb$/.test(selector) && /(^|[\s;])color:/.test(body));
  assert.ok(others.length > 0 && others.every(([selector]) => selector.includes(':not(.today)')), 'days outside the month are paler, but not today');
});
