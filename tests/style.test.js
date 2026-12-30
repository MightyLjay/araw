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

test('on a phone, what gets the keyboard stops above the bar at the bottom', () => {
  const small = css.slice(css.search(/@media[^{]*\{(?:(?!@media)[\s\S])*\.sections \{ position: fixed/));
  const px = (rule) => Number(small.match(rule)[1]);
  const bar = px(/body \{ padding-bottom: calc\((\d+)px/);
  assert.ok(px(/html \{ scroll-padding-bottom: calc\((\d+)px/) >= bar);
});

test('with larger text the top bar may take a second line, and at the usual size it never does', () => {
  const [, phone, desk] = css.match(/@media \(max-width: ([\d.]+)em\), \(min-width: 761px\) and \(max-width: ([\d.]+)em\) \{\s*\.bar, \.bar-actions \{ flex-wrap: wrap/).map(Number);
  assert.ok(phone * 16 < 360 && desk * 16 < 761, 'the usual size is 16 pixels');
  assert.ok(phone * 32 > 430 && desk * 32 > 1280, 'twice as large');
});

test("in Windows' high contrast, buttons and events have a line and the chosen one stands out", () => {
  const lines = rules.find(([, body]) => body.trim() === 'border: 1px solid;')[0];
  for (const part of ['.solid', '.event', '.block', '.chip', '.toast']) assert.ok(lines.includes(part), part);
  const chosen = rules.find(([, body]) => /forced-color-adjust: none; background: Highlight; color: HighlightText/.test(body))[0];
  assert.ok(chosen.includes('.views [aria-pressed="true"]') && chosen.includes('.today b'));
});
