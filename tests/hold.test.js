// The height that is kept free for the briefing. Here a letter is a pixel tall.
import assert from 'node:assert/strict';
import test from 'node:test';
import { say as sayDay } from '../public/js/dates.js';
import { createRuler } from '../public/js/hold.js';

const say = (headline, summary) => [['rest', ''], ['headline', headline], ['summary', summary]];
function ruler() {
  const asked = [];
  return { asked, ...createRuler((pieces) => { asked.push(pieces.map((p) => p[1])); return pieces.map(([kind, text]) => (kind === 'rest' ? 10.2 : text.length)); }) };
}

test('the briefing is as tall as its tallest version, rounded up', () => {
  assert.equal(ruler().tallest([say('aaaa', 'b'), say('a', 'bbbbbb'), say('aa', 'bb')], 390), 18);
});

test('every piece is measured once', () => {
  const r = ruler();
  r.tallest([say('one', 'x'), say('two', 'x'), say('one', 'yy')], 390);
  assert.deepEqual(r.asked, [['', 'one', 'x', 'two', 'yy']]);
  assert.equal(r.tallest([say('two', 'yy')], 390), 16);
  assert.equal(r.asked.length, 1, 'nothing is new, so nothing is measured');
  r.tallest([say('two', 'something new')], 390);
  assert.deepEqual(r.asked[1], ['something new']);
});

test('a new width or a new font measures everything again', () => {
  const r = ruler();
  r.tallest([say('one', 'x')], 390);
  r.tallest([say('one', 'x')], 330);
  r.forget();
  r.tallest([say('one', 'x')], 330);
  assert.deepEqual(r.asked, [['', 'one', 'x'], ['', 'one', 'x'], ['', 'one', 'x']]);
});

test('the tool that writes out dates is set up once, as the greeting alone asks 200 times', (t) => {
  let made = 0;
  const Real = Intl.DateTimeFormat;
  t.mock.method(Intl, 'DateTimeFormat', function Counted(...x) { made++; return new Real(...x); });
  for (let day = 10; day < 30; day++) sayDay(`2026-12-${day}`, { weekday: 'long', era: 'short' });
  assert.equal(made, 1);
  assert.equal(sayDay('2026-12-29', { weekday: 'long' }), 'Tuesday');
  assert.equal(sayDay('2026-12-29', { month: 'short', day: 'numeric' }), 'Dec 29');
});
