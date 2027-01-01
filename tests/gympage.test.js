// The Gym page and its built files.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { fingerprint } from '../gym/fingerprint.js';
import { openGym } from '../public/js/gym.js';
import { GYM, LATER } from '../public/js/offline.js';

const at = (file) => new URL(`../${file}`, import.meta.url);
const read = (file) => readFileSync(at(file), 'utf8');
const page = read('public/gym.html');
const front = read('public/index.html');

test('the built gym was made from the source that is here', () => {
  assert.equal(read('public/gym-app/source.txt').trim(), fingerprint(), 'run "npm run gym" and add public/gym-app');
});

test('both pages have the same sections at the top', () => {
  const nav = (html) => [...html.match(/aria-label="Sections">([\s\S]*?)<\/nav>/)[1].matchAll(/<a href="([^"]+)"[^>]*>(<svg[\s\S]*?<\/svg><span>\w+<\/span>)/g)].map(([, to, inside]) => [to.replace(/^\.\/(?=#)/, ''), inside]);
  assert.equal(nav(front).length, 5);
  assert.deepEqual(nav(page), nav(front));
});

test('the Gym page allows less than the front page, except for the pictures inside the 3D body', () => {
  const rules = (html) => Object.fromEntries(html.match(/Content-Security-Policy" content="([^"]+)"/)[1].split('; ').map((rule) => { const [name, ...from] = rule.split(' '); return [name, from]; }));
  const [here, there] = [rules(page), rules(front)];
  assert.deepEqual(here['default-src'], ["'none'"]);
  assert.deepEqual(here['connect-src'], ["'self'", 'blob:']);
  assert.ok(!there['connect-src'].includes('blob:'), 'the front page stays as strict as it was');
  for (const [name, from] of Object.entries(here)) for (const one of from) if (one !== "'none'" && name !== 'connect-src') assert.ok((there[name] ?? there['default-src']).includes(one), `${name} ${one}`);
  assert.doesNotMatch(page, /<script(?! type="module" src="js\/)|<style|\son\w+=/, 'nothing written into the page itself runs');
});

test('the front page never fetches the gym or its 3D bodies by itself', () => {
  assert.doesNotMatch(front, /gym-app|gym-body|gympage/);
  for (const file of LATER) assert.doesNotMatch(file, /gym-app|gym-body|gympage/);
  for (const file of GYM) assert.doesNotMatch(file, /gym-body/, 'a 3D body is kept once it was on the screen');
});

test('a device where the gym was opened keeps all of its page for when there is no connection', () => {
  for (const file of GYM) assert.ok(existsSync(at(`public/${file === 'gym' ? 'gym.html' : file}`)), file);
  const built = readdirSync(at('public/gym-app')).filter((name) => name !== 'source.txt').map((name) => `gym-app/${name}`);
  assert.deepEqual(GYM.filter((file) => file.startsWith('gym-app/')).sort(), built.sort());
  const first = new Set([...front.matchAll(/href="(js\/[\w-]+\.js)"/g)].map((m) => m[1]));
  for (const [, name] of read('public/js/gympage.js').matchAll(/from '\.\/([\w-]+\.js)'/g)) assert.ok([...first, ...LATER, ...GYM].includes(`js/${name}`), name);
});

test('when the gym can not open, the page says so in the place where it was loading, with a way to try again', () => {
  const script = read('public/js/gympage.js');
  assert.match(page, /<main id="gym"[^>]*><div class="gym-wait"><p>/);
  assert.match(script, /replaceChildren\(h\('div', \{ class: 'gym-wait' \}/, 'the sky stays behind the menu');
  assert.match(script, /location\.reload\(\) \}, 'Try again'/);
  assert.doesNotMatch(script, /\$\('gym'\)\.textContent/);
});

test('your own gym never shows made-up workouts, and no number before you log it', async () => {
  const script = read('public/js/gympage.js');
  assert.match(script, /gymOf\(own \? 'mine' : 'sample'/);
  assert.doesNotMatch(script, /gymsample|example/i);
  const { data } = await openGym({ shelf: null });
  for (const kind of ['workouts', 'bodyLogs', 'measurements', 'routines', 'exercises']) assert.deepEqual(data[kind], [], kind);
  assert.ok(!data.profile?.heightCm);
  const source = readdirSync(at('gym/src'), { recursive: true }).filter((name) => /\.tsx?$/.test(name) && !/test/.test(name)).map((name) => read(`gym/src/${name}`)).join('\n');
  assert.doesNotMatch(source, /isSample|getHost\(\)\.example/);
  assert.match(source, /weightKg !== undefined &&[\s\S]*bmi !== undefined &&[\s\S]*heightCm > 0 &&/, 'each number waits until it is known');
});

test('the gym opens light, and the 3D body comes after it', () => {
  const size = (file) => gzipSync(readFileSync(at(`public/${file}`)), { level: 9 }).length;
  assert.ok(size('gym-app/gym.js') + size('gym-app/gym.css') < 95000);
  assert.ok(size('gym-app/BodyStage.js') < 290000);
  assert.doesNotMatch(read('public/gym-app/gym.js').slice(0, 400), /from"\.\/BodyStage/);
  for (const type of ['male', 'female']) {
    const all = [`body-${type}.glb`, `details-${type}.webp`, `skin-${type}-medium.webp`].map((name) => statSync(at(`public/gym-body/${name}`)).size);
    assert.ok(all.reduce((a, b) => a + b) < 2700000, `${type}: one body and one skin`);
    for (const tone of ['light', 'medium', 'dark']) assert.ok(existsSync(at(`public/gym-body/skin-${type}-${tone}.webp`)));
  }
});

test('the gym brings no worker, manifest or outside address of its own, and says who made its parts', () => {
  assert.deepEqual(readdirSync(at('public/gym-app')).filter((name) => !/\.(js|css|txt)$/.test(name)), []);
  assert.doesNotMatch(read('public/gym-app/gym.css'), /url\(|@import/);
  assert.doesNotMatch(read('public/gym-app/gym.js'), /serviceWorker|indexedDB|manifest/);
  const credits = read('public/licenses/gym-LICENSES.md');
  for (const name of Object.keys(JSON.parse(read('gym/package.json')).dependencies)) assert.ok(credits.includes(name), name);
  assert.match(credits, /MakeHuman[\s\S]*CC0/);
});
