// The journal's place in the page. It writes down each day while it goes on, so any day can be opened later.
import { daysBetween, shift } from './dates.js';
import { h } from './dom.js';
import { clean, merged, openJournal, same } from './journal.js';
import { openPhotos } from './photos.js';
import { createSafe, SHUT } from './safe.js';
import { daysIn, onThisDay, searchDays } from './recall.js';
import { eventsOn, fillIn, recordOf, weatherOf } from './record.js';

const SOON = 400; // quick changes are written down together
const SAMPLE_DAY = 'araw.sample-day'; // the Tuesday that the sample's pages were kept for

let page = null; // the page of one day: one for both your own journal and the sample's
let back = null; // and the one that looks back at a week or month

/** The styles of the journal are only fetched once it is opened. */
let styled = null;
const styles = () => (styled ??= new Promise((done, fail) => document.head.append(h('link', { rel: 'stylesheet', href: 'journal.css', onload: done, onerror: () => fail(new Error('Its styles are missing.')) }))).catch((error) => { styled = null; throw error; }));

/** The sample moves along to this week's Tuesday, and what you wrote in it moves with it. */
async function moveSample(shelf, today) {
  const kept = await shelf.use('kept');
  const by = daysBetween(kept.get(SAMPLE_DAY) ?? today, today);
  if (kept.get(SAMPLE_DAY) === today) return;
  if (by) {
    const old = [...await shelf.use('sample')];
    const moved = old.map(([key, item]) => [key.replace(/\d{4}-\d\d-\d\d$/, (date) => shift(date, by)), key.startsWith('habit/') && item.value ? { ...item, value: { ...item.value, made: shift(item.value.made, by), ...(item.value.ended && { ended: shift(item.value.ended, by) }) } } : item]);
    await shelf.put('sample', [...old.map(([key]) => [key, undefined]), ...moved]);
  }
  await shelf.put('kept', [[SAMPLE_DAY, today]]);
}

/**
 * act: the mode this journal is `of` and the mode() that is open, today() for its date, shelf() for where things are kept,
 * day() for what recordOf() needs, past() for what fillIn() needs or null while that isn't known,
 * signedIn() for whether photos can go online, about(date) for { events, light } of any day as the calendar has it, changed(keys) and wrote() after a change.
 */
export async function createDiary(act) {
  const own = act.of === 'mine';
  const shelf = await act.shelf();
  if (!own && shelf) await moveSample(shelf, act.today()).catch(() => {});
  const sample = own ? null : await import('./memories.js');
  const given = sample?.memories(act.today()) ?? {};
  let safe = null;
  const book = await openJournal({ shelf, given, ...(!own && { table: 'sample' }), hear(keys) {
    safe?.heard(keys);
    if (!keys.length || keys.some((key) => !safe?.isQuiet(key))) act.changed(keys);
  } });
  const photos = await openPhotos({ shelf, book, ...(own ? { signedIn: act.signedIn } : { table: 'sample-photos', given: sample.pictures }) });
  photos.tidy();
  safe = createSafe({ book, photos, changed: act.changed, wrote: act.wrote }); // from here on, what you wrote is read and saved through it
  let timer;
  let seen = ''; // the day as this browser last saw it
  let filled = '';
  let asked = false;

  const save = (key, value) => { const saved = safe.put(key, value); saved.then(act.wrote); act.wrote(); return saved; };

  /** Writes down today, when something in it changed here. What another device changed is left alone. */
  function writeDown() {
    if (act.mode() !== act.of) return;
    const date = act.today();
    const day = act.day();
    const now = JSON.stringify([date, recordOf({ ...day, now: 0 })]);
    if (now !== seen) { seen = now; save(`day/${date}`, recordOf(day, book.get(`day/${date}`))); }
    if (own) fill();
  }
  /** The days before this one, from what is still known about them. */
  function fill() {
    const past = act.past();
    if (!past || past.known === filled) return;
    filled = past.known;
    for (const [date, day] of Object.entries(fillIn({ ...past, today: act.today(), days: (d) => book.get(`day/${d}`) }))) save(`day/${date}`, day);
  }

  const entry = (date) => safe.get(`entry/${date}`);
  return {
    book, photos, safe, writeDown, eventsOn, weatherOf, entry,
    /** Something in today changed. */
    remember() { clearTimeout(timer); timer = setTimeout(writeDown, SOON); },
    /** Everything known about a day: { done, plan, events, weather }, with `events` missing if nobody knows. */
    record(date) {
      const kept = book.get(`day/${date}`);
      if (date === act.today()) return recordOf(act.day(), kept);
      const { events, light } = act.about(date);
      const known = date > act.today() ? {} : kept ?? {};
      return { ...known, events: known.settled ? known.events ?? [] : events ?? known.events, weather: known.weather ?? weatherOf(light) };
    },
    /** The days a search fits, see recall.js. */
    search: (query) => searchDays(query, { entries: safe.all('entry'), records: book.all('day'), today: act.today() }),
    daysIn: (query) => daysIn(query, act.today()),
    /** What you wrote on the same date before. */
    before: (date) => onThisDay(date, safe.all('entry').map(([day]) => day), entry),
    /** Whether something was written on a day, or how it was. A habit alone doesn't count. */
    written: safe.written,
    habits: () => book.all('habit'),
    putHabit: (id, habit) => save(`habit/${id}`, habit),
    habitUsed: (id) => safe.shut || safe.all('entry').some(([, page]) => page.habits?.[id]),
    /**
     * Saves a page. `began` is the page as it was when you began to change it. If another device changed it
     * since, both changes are kept. Resolves to whether it was saved.
     */
    write(date, next, began) {
      const now = entry(date);
      if (now === SHUT) { const { locked, ...page } = next; return save(`entry/${date}`, page); } // it waits there until the lock is opened
      const value = same(now, began) ? next : merged(`entry/${date}`, began, { value: next, at: Date.now() }, now ? { value: now, at: 0 } : { gone: true, at: 0 });
      const tidy = clean(value ?? {});
      if (own && !asked) { asked = true; navigator.storage?.persist?.().catch(() => {}); } // so the browser doesn't clear it to make room
      return save(`entry/${date}`, Object.keys(tidy).length ? tidy : undefined);
    },
    /** The sample starts over. */
    async startOver() { await book.clear(); await photos.clear(); seen = ''; },
    /** The page that shows one day. It is fetched the first time you open one. */
    page: () => (page ??= Promise.all([import('./daypage.js'), styles()]).then(([{ createDayPage }]) => createDayPage(act.forPage)).catch((error) => { page = null; throw error; })),
    /** The page that looks back at a week or a month. */
    back: () => (back ??= Promise.all([import('./lookback.js'), styles()]).then(([{ createLookPage }]) => createLookPage(act.forBack)).catch((error) => { back = null; throw error; })),
  };
}
