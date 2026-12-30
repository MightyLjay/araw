// When the sea is drawn. The graphics chip is a stand-in that says yes to everything.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createScene } from '../public/js/scene.js';

test('the sea is drawn again when "gone" and "back" arrive together', (t) => {
  let drawn = 0;
  let news;
  let frame = null;
  const gl = new Proxy({}, { get: (_, name) => (/^[A-Z_\d]+$/.test(name) ? 1 : name === 'drawArrays' ? () => { drawn++; } : () => ({})) });
  const canvas = { width: 1, height: 1, getContext: () => gl, addEventListener() {} };
  const browser = {
    document: { hidden: false, addEventListener() {} }, devicePixelRatio: 1,
    requestAnimationFrame: (f) => { frame = f; return 1; },
    IntersectionObserver: class { constructor(f) { news = f; } observe() {} },
  };
  for (const [name, value] of Object.entries(browser)) { globalThis[name] = value; t.after(() => { delete globalThis[name]; }); }
  let clock = 1000;
  const paint = () => { const f = frame; frame = null; f?.(clock += 100); };

  const scene = createScene(canvas, { still: () => true, onLost() {} });
  const view = { width: 100, height: 50, sun: {}, cloud: {}, boats: [] };
  const redraws = () => { const before = drawn; scene.set(view); paint(); return drawn - before; };
  assert.equal(redraws(), 1);
  news([{ isIntersecting: false }]);
  paint();
  assert.equal(redraws(), 0, 'nobody sees it');
  news([{ isIntersecting: false }, { isIntersecting: true }]);
  paint();
  assert.equal(redraws(), 1, 'it is back');
});
