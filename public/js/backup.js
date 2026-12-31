// Everything Araw keeps for you, as one file. The file is a page of its own: any browser can open it to
// read your days, without Araw. The same file holds everything as data, so Araw can put it all back.
import { say } from './dates.js';
import { byDay, isSound, lineOf, setsLine } from './gym.js';
import { merged, same } from './journal.js';
import { wholeSky } from './sky.js';
import { clock, DAY_START } from './time.js';

const FORMAT = 'araw-everything';
const VERSION = 1;
const KEY = /^(?:(?:day|entry)\/\d{4}-\d\d-\d\d|habit\/[\w-]{1,60})$/;
const isMap = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const safe = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ---------- making the file ---------- */

const STYLE = `:root{color-scheme:light}body{max-width:720px;margin:0 auto;padding:40px 20px 80px;font:17px/1.6 Figtree,'Segoe UI',system-ui,sans-serif;color:#12204a;background:#f3f8fe}
h1{font-size:2.2rem;line-height:1.1;margin:0 0 8px}h2{margin:56px 0 0;font-size:1.6rem}h3{margin:0;font-size:1.25rem;line-height:1.3}p{margin:8px 0}.note{color:#4a5878}
article{margin-top:34px;break-inside:avoid-page}.sky{height:10px;border-radius:5px;margin:0 0 12px}.words{white-space:pre-wrap;overflow-wrap:anywhere;font-size:1.1rem}ul{margin:10px 0 0;padding:0;list-style:none;color:#4a5878;font-size:.95rem}
img{display:block;max-width:100%;max-height:560px;border-radius:10px;margin:12px 0}blockquote{margin:10px 0;padding-left:14px;border-left:3px solid #ffc93c;white-space:pre-wrap}`;

/** A day as parts of the page. The photos are parts of their own, as they are big. */
function dayAsPage(date, { entry = {}, record = {}, photos, about, training }) {
  const { done = {}, events = [], weather } = record;
  const list = [
    ...events.map((e) => [e.allDay ? -1 : e.start, `${e.allDay ? 'All day' : `${clock(e.start)} to ${clock(e.end)}`}, ${e.title}${e.place ? `, ${e.place}` : ''}`]),
    ...Object.values(done).map((d) => [d.at ?? 1440, `${d.at == null ? 'Done' : `${clock(d.at)}, done`}: ${d.title}`]),
  ].sort((a, b) => a[0] - b[0]);
  const sky = weather && [`High of ${weather.high}°`, ...(weather.rains ?? []).map((r) => `rain from ${clock(r.start)} to ${clock(r.end)}`)].join(', ');
  const gym = training ? [`Gym: ${lineOf(training)}`, ...training.workouts.map(setsLine)] : [];
  const image = (photo) => (photos.has(photo?.id) ? [`<img data-photo="${photo.id}" alt="Your photo of this day" src="`, photos.get(photo.id), '">'] : []);
  return [`<article id="day-${date}"><div class="sky" style="background:${wholeSky({ sunrise: 360, sunset: 1080, rains: [], ...weather }, DAY_START, '90deg')}"></div><h3>${say(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</h3>
${[sky, ...about, ...gym].filter(Boolean).map((line) => `<p class="note">${safe(line)}</p>`).join('')}`, ...image(entry.photo), `${entry.locked ? '<p class="note">This page is locked. Araw can open it with your passphrase.</p>' : ''}
${entry.text ? `<p class="words">${safe(entry.text)}</p>` : ''}`, ...(entry.also ?? []).flatMap((x) => (x.photo ? image(x.photo) : [`<p class="note">Another version:</p><blockquote>${safe(x.text)}</blockquote>`])), `${list.length ? `<ul>${list.map(([, text]) => `<li>${safe(text)}</li>`).join('')}</ul>` : ''}</article>\n`];
}

/**
 * The file, in parts to put one after the other. `pages` are the journal's [key, value], `state` is your
 * to-dos and events as they are saved, `photos` is a Map of a photo's id to the picture (as a data: address), and
 * about(entry) can say more about a page, such as its mood. `gym` is the whole gym as { pages, data }, see gym.js.
 */
export function asFile({ pages, state, city, gym, photos = new Map(), made = Date.now(), today, name = 'Your days', about = () => [] }) {
  const of = Object.fromEntries(pages);
  const training = gym ? byDay(gym.data) : new Map();
  const dates = [...new Set([...pages.filter(([key]) => /^(day|entry)\//.test(key)).map(([key]) => key.split('/')[1]), ...training.keys()])].sort();
  const data = JSON.stringify({ format: FORMAT, version: VERSION, made, today, city, state, pages, gym: gym?.pages }).replace(/</g, '\\u003c');
  const parts = [`<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${safe(name)}, from Araw</title><style>${STYLE}</style></head><body>
<h1>${safe(name)}</h1><p>Everything Araw kept until ${say(today, { month: 'long', day: 'numeric', year: 'numeric' })}. ${dates.length} ${dates.length === 1 ? 'day' : 'days'}, oldest first.</p>
<p class="note">To put it all back into Araw, open your own day there, press My day, then Restore from a file, and choose this file. Anyone who has this file can read it, so keep it somewhere safe.</p>\n`];
  let month = '';
  for (const date of dates) {
    if (date.slice(0, 7) !== month) { month = date.slice(0, 7); parts.push(`<h2>${say(date, { month: 'long', year: 'numeric' })}</h2>\n`); }
    parts.push(...dayAsPage(date, { entry: of[`entry/${date}`], record: of[`day/${date}`], photos, about: about(of[`entry/${date}`] ?? {}, date), training: training.get(date) }));
  }
  const open = (state?.tasks ?? []).filter((t) => !state.done?.[t.id]);
  if (open.length) parts.push(`<h2>Still to do</h2>\n<ul>${open.map((t) => `<li>${safe(t.title)}</li>`).join('')}</ul>\n`);
  parts.push(`<script type="application/json" id="araw-data">${data}</script>\n</body></html>\n`);
  return parts;
}

/* ---------- reading it back ---------- */

export class Unreadable extends Error {}

const PHOTO = '<img data-photo="';
const DATA = '<script type="application/json" id="araw-data">';
function bytesFrom(base64) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(base64);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}
/** Takes a file apart: its data as text, and the photos. With years of photos a file is too big to be read in one go. */
async function apart(chunks) {
  const photos = new Map();
  const data = [];
  let [rest, start] = ['', ''];
  for await (const chunk of chunks) {
    if (start.length < 3000) start += chunk.slice(0, 3000);
    if (data.length) { data.push(chunk); continue; }
    rest += chunk;
    for (;;) {
      const [photo, script] = [rest.indexOf(PHOTO), rest.indexOf(DATA)];
      if (script >= 0 && (photo < 0 || script < photo)) { data.push(rest.slice(script + DATA.length)); break; }
      const end = photo < 0 ? -1 : rest.indexOf('>', photo);
      if (end < 0) { rest = photo < 0 ? rest.slice(-DATA.length) : rest.slice(photo); break; }
      const [, id, picture] = rest.slice(photo, end).match(/^<img data-photo="([a-z0-9]{12,40})" [^>]*?src="data:image\/(?:webp|jpeg|png);base64,([A-Za-z0-9+/=]+)"/) ?? [];
      if (id) try { photos.set(id, new Blob([bytesFrom(picture)])); } catch { /* a damaged photo is left out */ }
      rest = rest.slice(end);
    }
  }
  const text = data.join('');
  const end = text.indexOf('</script>');
  return { start, photos, found: end < 0 ? null : text.slice(0, end) };
}

/* A file can be damaged, or changed by hand. What doesn't look like a page of Araw is left out, so it can't stop a day from opening. */
const isText = (x) => typeof x === 'string';
const isMinute = (x) => Number.isFinite(x);
const isDate = (x) => isText(x) && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().startsWith(x);
const maybe = (is) => (x) => x === undefined || is(x);
const has = (parts) => (x) => isMap(x) && Object.entries(parts).every(([part, is]) => is(x[part]));
const those = (is) => (x) => (isMap(x) ? Object.fromEntries(Object.entries(x).filter(([, one]) => is(one))) : undefined);
const eachThat = (is) => (x) => (Array.isArray(x) ? x.filter(is) : undefined);
const when = (is) => (x) => (is(x) ? x : undefined);
const isPhoto = has({ id: (id) => isText(id) && /^[a-z0-9]{1,40}$/.test(id), w: isMinute, h: isMinute });
const PARTS = {
  day: {
    done: those(has({ title: isText, minutes: maybe(isMinute), at: maybe(isMinute) })), plan: those(has({ title: isText, start: isMinute, minutes: maybe(isMinute) })),
    events: eachThat((e) => has({ id: isText, title: isText, kind: maybe(isText), place: maybe(isText) })(e) && (e.allDay === true || (isMinute(e.start) && isMinute(e.end)))),
    weather: when((x) => has({ high: isMinute, sunrise: maybe(isMinute), sunset: maybe(isMinute), rains: maybe(Array.isArray) })(x) && (x.rains ?? []).every(has({ start: isMinute, end: isMinute }))),
    settled: when((x) => x === true),
  },
  entry: {
    text: when(isText), mood: when((x) => [1, 2, 3, 4, 5].includes(x)), habits: those((x) => x === true), photo: when(isPhoto),
    also: eachThat((x) => has({ id: isText, at: maybe(isMinute) })(x) && (isText(x.text) || isPhoto(x.photo))),
  },
};
/** A page from a file with only the parts that are what they should be, or undefined when nothing is left. */
function sound(key, page) {
  const [kind, id] = key.split('/');
  if (kind === 'habit') return has({ name: (x) => isText(x) && x.trim() !== '', made: isDate, ended: maybe(isDate) })(page) ? page : undefined;
  const right = isDate(id) ? Object.fromEntries(Object.entries(PARTS[kind]).map(([part, take]) => [part, take(page[part])]).filter(([, value]) => value !== undefined)) : {};
  return Object.keys(right).length ? right : undefined;
}

/** What a file holds: { made, today, city, state, pages, gym, photos }. Takes its text in parts. Throws Unreadable with words to show. */
export async function readFile(chunks) {
  const { start, photos, found } = await apart(chunks);
  if (!found) throw new Unreadable(/araw/i.test(start) ? "That file isn't complete. Its end is missing." : "That isn't a file from Araw. It ends in .html and its name starts with “araw”.");
  let data;
  try { data = JSON.parse(found); } catch { throw new Unreadable('That file is damaged, so nothing was changed.'); }
  if (data.format !== FORMAT || !Array.isArray(data.pages)) throw new Unreadable("That isn't a file from Araw.");
  if (data.version > VERSION) throw new Unreadable('That file was made by a newer Araw. Reload this page, then try again.');
  const pages = data.pages.filter((page) => Array.isArray(page) && KEY.test(page[0]) && isMap(page[1])).map(([key, page]) => [key, sound(key, page)]).filter(([, page]) => page);
  const today = isDate(data.today) ? data.today : undefined;
  return { made: today ? Number(data.made) || 0 : 0, today, city: has({ name: isText, lat: isMinute, lon: isMinute })(data.city) ? data.city : undefined, state: isMap(data.state) ? data.state : null, pages, gym: Array.isArray(data.gym) ? data.gym.filter(isSound) : [], photos };
}

/**
 * What restoring would change. get(key) is the page as it is now. Nothing here is ever thrown away: a page
 * that differs in both keeps both versions. Returns the changed pages as [key, value], and counts days: the
 * ones `added`, the ones with `both` versions of what you wrote, and the ones that only get `fuller`.
 */
export function changesFrom(found, get) {
  const changes = [];
  const days = { added: new Set(), both: new Set(), fuller: new Set() };
  for (const [key, value] of found.pages) {
    const now = get(key);
    const next = now === undefined ? value : same(now, value) ? now : merged(key, undefined, { value: now, at: Infinity }, { value, at: found.made });
    if (same(now, next)) continue;
    changes.push([key, next]);
    const [, date] = key.match(/^(?:day|entry)\/(.+)$/) ?? [];
    if (date) days[get(`day/${date}`) === undefined && get(`entry/${date}`) === undefined ? 'added' : next.also ? 'both' : 'fuller'].add(date);
  }
  return { pages: changes, added: days.added.size, both: days.both.size, fuller: days.fuller.size };
}

/**
 * Your to-dos and events with the ones from the file added. Both are as they stand today. What you finished
 * on another day (`finished` holds the ids) stays finished.
 */
export function joined(now, old, finished = new Set()) {
  const only = (list) => old[list].filter((x) => !now[list].some((y) => y.id === x.id));
  const tasks = only('tasks').filter((t) => !finished.has(t.id));
  const both = (part) => ({ ...old[part], ...now[part] });
  const known = new Set([...now.tasks, ...tasks].map((t) => t.id));
  const forKnown = (part) => Object.fromEntries(Object.entries(both(part)).filter(([id]) => known.has(id) || id in now[part]));
  // A link in a file could lead anywhere, and only Google's own events have one.
  return { ...now, tasks: [...now.tasks, ...tasks], events: [...now.events, ...only('events').map(({ link, locked, ...e }) => e)], done: forKnown('done'), plan: forKnown('plan'), answered: both('answered'), changed: both('changed'), projects: both('projects') };
}
