// Keeps what you change in this browser. account.js also saves it online if you're signed in there.
import { shift } from './dates.js';
import { rebase } from './events.js';
import { KEEP_EVENTS } from './sync.js';

const KEYS = { sample: 'araw.sample.v1', mine: 'araw.mine.v1' };
export const keyFor = (mode) => KEYS[mode];
const SETTINGS = 'araw.settings.v1';
const SYNC = 'araw.sync.v1';
const empty = () => ({ done: {}, answered: {}, plan: {}, tasks: [], events: [], changed: {}, projects: {} });

const isMap = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function read(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return isMap(value) ? value : null;
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private windows can refuse storage. The page still works until it is closed.
  }
}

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

/** False in a private window that refuses storage. */
export function works() {
  try { localStorage.setItem('araw.try', '1'); localStorage.removeItem('araw.try'); return true; } catch { return false; }
}

/** A new day starts with yesterday's unfinished tasks and your own events, but no plan. */
export function newDay(state, date) {
  if (state.date === date) return state;
  const events = state.events.map((e) => ({ date: state.date ?? date, ...e })).filter((e) => (e.last ?? e.date) >= shift(date, -KEEP_EVENTS));
  return { ...empty(), date, answered: state.answered, projects: state.projects ?? {}, events, tasks: state.tasks.filter((t) => !state.done[t.id]) };
}

/** `date` is today on your own day. On the sample day it is the Tuesday the week is built around. */
export function load(mode, date) {
  const state = mended(read(KEYS[mode]));
  return mode === 'mine' ? newDay(state, date) : rebase(state, date);
}
export const save = (mode, state) => write(KEYS[mode], state);
/** A broken day doesn't count, or what is missing from it would look deleted and disappear online too. */
export const has = (mode) => { const kept = read(KEYS[mode]); return kept !== null && !isBroken(kept); };

export function clear(mode) {
  try {
    localStorage.removeItem(KEYS[mode]);
  } catch { /* nothing was saved */ }
  return empty();
}

/** What this browser last heard from the server, so it knows what is new on either side. */
export const syncState = () => read(SYNC);
export function setSyncState(value) {
  if (value) return write(SYNC, value);
  try { localStorage.removeItem(SYNC); } catch { /* nothing was saved */ }
}

export const setting = (name) => read(SETTINGS)?.[name];
export const setSetting = (name, value) => write(SETTINGS, { ...read(SETTINGS), [name]: value });
