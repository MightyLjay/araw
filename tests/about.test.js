// The page about how Araw works makes claims. These check that they are still true.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import * as sample from '../public/js/data.js';
import { briefing, plain } from '../public/js/briefing.js';
import { dayName } from '../public/js/dates.js';
import { parse } from '../public/js/parse.js';
import { sky } from '../public/js/sky.js';
import { at, clock, duration } from '../public/js/time.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url));
const text = (html) => html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').trim();
const page = read('public/about.html').toString();
const home = read('public/index.html').toString();

test('the three briefings on the page are what Araw really says', () => {
  const day = { events: sample.events.map((e) => ({ ...e, ends: e.end })), tasks: sample.tasks, emails: sample.emails, done: {}, answered: {}, plan: {}, rains: sample.rains };
  const moments = [...page.matchAll(/<li class="\w+"><b>(.*?)<\/b><strong>(.*?)<\/strong><span>(.*?)<\/span>/g)].map((m) => m.slice(1).map(text));
  assert.equal(moments.length, 3);
  for (const [i, now] of [at(7, 40), at(14, 20), at(18, 30)].entries()) {
    const { headline, sentences } = briefing({ ...day, now });
    assert.equal(moments[i][0], clock(now));
    assert.equal(moments[i][1], plain(headline));
    assert.ok(plain(sentences[0]).startsWith(moments[i][2]), `${moments[i][2]} / ${plain(sentences[0])}`);
  }
});

test('the first words in the page are the ones Araw writes, under the sky its sunrise starts with', () => {
  const day = { events: sample.events.map((e) => ({ ...e, ends: e.end })), tasks: sample.tasks, emails: sample.emails, done: {}, answered: {}, plan: {}, rains: sample.rains, sunset: sample.sunset, now: sample.opensAt };
  const { greeting, headline, sentences } = briefing(day);
  const written = (mark) => text(home.match(new RegExp(`<(\\w+) class="[^"]*"? ?${mark}[^>]*>(.*?)</\\1>`))[2]);
  assert.equal(written('id="greeting"'), `${greeting}, ${sample.person}. It's Tuesday.`);
  assert.equal(written('id="headline"'), plain(headline));
  for (const copy of [written('id="summary"'), text(home.match(/first-details">(.*?)<\/p>/)[1])]) assert.equal(copy, sentences.map(plain).join(' '));
  const css = read('public/app.css').toString().match(/body\.first\[data-night\][^{]*\{([^}]*)\}/)[1];
  const dawn = sky(at(5, 20), sample);
  for (const [name, colour] of [['top', dawn.top], ['middle', dawn.middle], ['haze', dawn.haze], ['horizon', dawn.horizon]]) assert.ok(css.includes(`--sky-${name}: ${colour};`), name);
});

test('everything the server keeps is listed on this page, where the settings point to', () => {
  const [about, front] = ['about', 'index'].map((name) => readFileSync(new URL(`../public/${name}.html`, import.meta.url), 'utf8'));
  assert.match(front, /href="about#data"/);
  const kept = about.match(/id="data"[\s\S]*?Araw's server<\/dt><dd>([\s\S]*?)<\/dd>/)[1];
  for (const one of ['to-dos', 'next steps', 'city', 'events waiting for Google', 'journal', 'photos', 'calendar each day', 'workouts and measurements', 'key to Google', 'sender or subject']) assert.ok(kept.includes(one), one);
});

test('the examples of quick add are what it really understands', () => {
  const today = '2026-12-29'; // a Tuesday, as the page says
  const rows = [...page.matchAll(/<tr><td>(.*?)<\/td><td>(.*?)<\/td><\/tr>/g)].map((m) => m.slice(1).map(text));
  assert.ok(rows.length >= 5);
  for (const [typed, told] of rows) {
    const found = parse(typed, at(7, 40), today, { dayFirst: false });
    const day = (key) => (key === today ? 'today' : dayName(key));
    const long = found.end - found.start;
    const said = found.type === 'event' ? `${found.title}, ${day(found.date)} at ${clock(found.start)}${long === 30 ? '' : `, for ${duration(long)}`}`
      : found.dueDate ? `${found.title}, to finish by ${day(found.dueDate)} at ${clock(found.dueTime)}` : `${found.title}, for ${duration(found.minutes)}`;
    assert.equal(told, said);
  }
});

test('the page opens with less than 200 KB, fonts included', () => {
  const files = [...home.matchAll(/(?:href|src)="((?:js|fonts)\/[^"]+|app\.css)"/g)].map((m) => m[1]);
  assert.ok(files.length > 25);
  const sent = [...new Set(files)].reduce((sum, name) => sum + (name.endsWith('woff2') ? read(`public/${name}`).length : gzipSync(read(`public/${name}`)).length), gzipSync(home).length);
  assert.ok(sent < 200 * 1024, `${Math.round(sent / 1024)} KB`);
});

test('there are more than 100 tests, and no packages', () => {
  const count = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.test.js')).reduce((sum, f) => sum + (read(`tests/${f}`).toString().match(/^\s*test\(/gm) ?? []).length, 0);
  assert.ok(count > 100, String(count));
  const { dependencies, devDependencies } = JSON.parse(read('package.json'));
  assert.equal(dependencies ?? devDependencies, undefined);
});

test('a visitor gets from the first screen to the page and to the code', () => {
  assert.match(home, /<aside class="intro"[\s\S]*?<a href="about"/);
  for (const html of [home, page]) assert.ok(html.includes('href="https://github.com/MightyLjay/araw"'));
  assert.doesNotMatch(page, /<script| style=| on\w+=/, 'its own rules would block these');
});
