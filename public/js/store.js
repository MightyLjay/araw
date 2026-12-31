// Keeps what you change in this browser. account.js also saves it online if you're signed in there.
// The sample and your settings are small, and stay in the small storage (localStorage). Your own day
// goes to the bigger one (shelf.js).
import { shift } from './dates.js';
import { rebase } from './events.js';
import { openShelf } from './shelf.js';
import { KEEP_EVENTS, together } from './sync.js';

const KEYS = { sample: 'araw.sample.v1', mine: 'araw.mine.v1' };
export const keyFor = (mode) => KEYS[mode];
const SETTINGS = 'araw.settings.v1';
const SYNC = 'araw.sync.v1';
const MOVED = 'araw.moved'; // says that your day is in the bigger storage
const BIG = [KEYS.mine, SYNC];
const empty = () => ({ done: {}, answered: {}, plan: {}, tasks: [], events: [], changed: {}, projects: {} });

const isMap = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/* ---------- where things are kept ---------- */

let shelf = null;
let opening = null;
const inShelf = (key) => shelf && BIG.includes(key);
/** Written as text in both places, so what is read back is always a copy. */
const text = (key) => (inShelf(key) ? shelf.table('kept').get(key) ?? null : localStorage.getItem(key));
const parsed = (value) => { try { const found = JSON.parse(value); return isMap(found) ? found : null; } catch { return null; } };
function read(key) {
  try { return parsed(text(key)); } catch { return null; }
}

let trouble = ''; // '', full, refused (this browser saves nothing at all), stuck (your day is there, but can't be reached)
const watchers = new Set();
function tell(next) {
  if (next === trouble) return;
  trouble = next;
  for (const watch of watchers) watch(trouble);
}
/** '' when everything is saved, or why something isn't: full, refused or stuck. */
export const problem = () => trouble;
export const onProblem = (watch) => watchers.add(watch);
/** Whether this browser saved something for Araw before. If so, a refusal means that it is full. */
const usedBefore = () => { try { return localStorage.length > 0; } catch { return false; } };

/** Resolves to whether it was saved. In the small storage that is known right away. */
function write(key, value) {
  const kept = value === null ? undefined : JSON.stringify(value);
  if (inShelf(key)) return shelf.put('kept', [[key, kept]]).then(() => { if (!shelf.owes) tell(''); return true; }, () => { tell('full'); return false; });
  try {
    if (kept === undefined) localStorage.removeItem(key); else localStorage.setItem(key, kept);
    if (trouble !== 'stuck') tell('');
    return Promise.resolve(true);
  } catch {
    tell(shelf || usedBefore() ? 'full' : 'refused');
    return Promise.resolve(false);
  }
}
/** Tries again to save what could not be saved. */
export async function retry(mode, state) {
  const [day] = await Promise.all([write(KEYS[mode], state), shelf?.owes && shelf.retry().catch(() => {})]);
  return day;
}

/** Gets the bigger storage ready, and moves your day there the first time. Your own day needs this before anything else. */
export const open = () => (opening ??= openShelf().then(async (found) => {
  const kept = await found.use('kept');
  await moveIn(found, kept);
  shelf = found;
  shelf.listen((table, keys) => { if (table === 'kept' && keys.includes(KEYS.mine)) news(); });
  return found;
}).catch((error) => {
  // Without it everything stays in the small storage, as it always did. If your day was moved before, it is safe but out of reach.
  try { if (localStorage.getItem(MOVED)) tell('stuck'); } catch { /* there is no storage at all */ }
  if (globalThis.indexedDB) console.warn(`Araw can't use this browser's bigger storage: ${error?.message}`);
  return null;
}));

/** Copies what an earlier Araw kept in the small storage. The old copy goes once the new one has been read back. */
async function moveIn(found, kept) {
  let old;
  try { old = BIG.map((key) => [key, localStorage.getItem(key)]).filter(([, value]) => value !== null); } catch { return; }
  const at = Object.fromEntries(old);
  const changes = kept.has(KEYS.mine) ? joined(kept, at) : old;
  if (changes.length) {
    await found.put('kept', changes);
    for (const [key, value] of changes) if (await found.one('kept', key) !== value) throw new Error('What was moved did not arrive.');
  }
  try { localStorage.setItem(MOVED, '1'); for (const [key] of old) localStorage.removeItem(key); } catch { /* full: the copy left behind is moved again next time, which changes nothing */ }
}
/** A tab with an earlier Araw can go on saving in the old place. What only it has is added to what is here. */
function joined(kept, at) {
  const [now, before] = [parsed(kept.get(KEYS.mine)), parsed(at[KEYS.mine])];
  const [sync, old] = [parsed(kept.get(SYNC)), parsed(at[SYNC])];
  if (!now) return Object.entries(at);
  if (sync && old) { // signed in: only what it hadn't sent yet is new
    const newer = Object.entries(old.items ?? {}).filter(([key, item]) => !item.sent && !(sync.items[key]?.at >= item.at));
    if (!newer.length) return [];
    const items = { ...sync.items, ...Object.fromEntries(newer) };
    return [[SYNC, JSON.stringify({ ...sync, items })], [KEYS.mine, JSON.stringify(together(items, now.date))]];
  }
  if (!before) return [];
  const state = mended(now);
  const missing = (list) => mended(before)[list].filter((x) => !state[list].some((y) => y.id === x.id));
  const [tasks, events] = [missing('tasks'), missing('events')];
  return tasks.length + events.length ? [[KEYS.mine, JSON.stringify({ ...state, tasks: [...state.tasks, ...tasks], events: [...state.events, ...events] })]] : [];
}
let news = () => {};
/** hear(): another tab saved your day. */
export const onNews = (hear) => { news = hear; };

/** False in a private window that refuses storage. */
export function works() {
  if (shelf) return true;
  try { localStorage.setItem('araw.try', '1'); localStorage.removeItem('araw.try'); return true; } catch { return false; }
}

/* ---------- your day ---------- */

/** A saved day with a part missing or broken still opens, with the parts that are fine. */
function mended(kept) {
  const state = { ...kept };
  for (const [part, none] of Object.entries(empty())) {
    if (!Array.isArray(none)) state[part] = isMap(kept?.[part]) ? kept[part] : none;
    else state[part] = Array.isArray(kept?.[part]) ? kept[part].filter((x) => x?.id != null && typeof x.title === 'string') : none;
  }
  return state;
}
const isBroken = (kept) => Object.entries(empty()).some(([part, none]) => kept[part] !== undefined && (Array.isArray(none) ? !Array.isArray(kept[part]) : !isMap(kept[part])));

/** A new day starts with yesterday's unfinished tasks and your own events, but no plan. */
export function newDay(state, date) {
  if (state.date === date) return state;
  const events = state.events.map((e) => ({ date: state.date ?? date, ...e })).filter((e) => (e.last ?? e.date) >= shift(date, -KEEP_EVENTS));
  return { ...empty(), date, answered: state.answered, projects: state.projects ?? {}, events, tasks: state.tasks.filter((t) => !state.done[t.id]) };
}

/** Your day just as it was saved, also when that was days ago. */
export const last = () => { const kept = read(KEYS.mine); return kept && mended(kept); };
/** `date` is today on your own day. On the sample day it is the Tuesday the week is built around. */
export function load(mode, date) {
  const state = mended(read(KEYS[mode]));
  return mode === 'mine' ? newDay(state, date) : rebase(state, date);
}
/** A day from somewhere else, such as a file, as it stands today. */
export const adopted = (state, date) => newDay(mended(state), date);
/** Resolves to whether it was saved. */
export const save = (mode, state) => write(KEYS[mode], state);
/** A broken day doesn't count, or what is missing from it would look deleted and disappear online too. */
export const has = (mode) => { const kept = read(KEYS[mode]); return kept !== null && !isBroken(kept); };

export function clear(mode) {
  write(KEYS[mode], null);
  return empty();
}

/** What this browser last heard from the server, so it knows what is new on either side. */
export const syncState = () => read(SYNC);
export const setSyncState = (value) => write(SYNC, value ?? null);

export const setting = (name) => read(SETTINGS)?.[name];
export const setSetting = (name, value) => write(SETTINGS, { ...read(SETTINGS), [name]: value });
