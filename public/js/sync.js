// Works out what changed on this device, and puts together what every device changed.
//
// Your day is taken apart into small items, such as "task/own-1" or "done/2026-12-28/own-1", so two
// devices only ever disagree about the very same thing, and then the newest change wins.
// `items` is what this browser last knew: { value, at, sent }, or { gone, at, sent } for a deletion
// that still has to be sent.

import { shift } from './dates.js';

export const KEEP_EVENTS = 60; // days your own events stay after they're over
const LISTS = { done: true, plan: true, answered: false, changed: false, projects: false }; // true: belongs to one day
const nameOf = (list) => (list === 'projects' ? 'project' : list);

/** Your saved day as items. */
export function apart(state) {
  const found = new Map();
  for (const t of state.tasks) found.set(`task/${t.id}`, t);
  for (const e of state.events) found.set(`event/${e.id}`, e);
  for (const [list, daily] of Object.entries(LISTS)) {
    for (const [id, value] of Object.entries(state[list] ?? {})) if (value !== undefined) found.set(`${nameOf(list)}/${daily ? `${state.date}/` : ''}${id}`, value);
  }
  return found;
}

/** The same thing written the same way, whichever order its parts were added in. */
const same = (a, b) => a === b || (typeof a === 'object' && typeof b === 'object' && a && b
  && Object.keys({ ...a, ...b }).every((k) => same(a[k], b[k])));

/** Whether two days hold the same things, with the tasks in the same order. */
export const sameDay = (a, b) => a.date === b.date && same(Object.fromEntries(apart(a)), Object.fromEntries(apart(b))) && same(a.tasks.map((t) => t.id), b.tasks.map((t) => t.id));

const past = (event, date) => (event.last ?? event.date ?? date) < shift(date, -KEEP_EVENTS);
/** The days each task was ticked off before `date`, as the time of the last tick. */
function ticked(items, date) {
  const found = new Map();
  for (const [key, { value, gone, at }] of Object.entries(items)) {
    if (!key.startsWith('done/') || gone || !value || key.slice(5, 15) >= date) continue;
    found.set(key.slice(16), Math.max(at, found.get(key.slice(16)) ?? 0));
  }
  return found;
}

/** Marks what is different from last time as changed now. */
export function note(items, state, now) {
  const next = { ...items };
  const today = apart(state);
  const over = ticked(items, state.date);
  for (const [key, value] of today) {
    const old = items[key];
    if (!old || old.gone || !same(old.value, value)) next[key] = { value, at: now, sent: false };
  }
  for (const [key, old] of Object.entries(items)) {
    // Ticks and plans from other days are left alone. They end with their day, nobody took them away.
    const [list, day] = key.split('/');
    if (today.has(key) || old.gone || (LISTS[list] && day !== state.date)) continue;
    // Finished tasks and old events also end by themselves. Calling that a deletion could undo what another device did since.
    if (list === 'task' && over.get(key.slice(5)) >= old.at) continue;
    if (list === 'event' && past(old.value, state.date)) continue;
    next[key] = { gone: true, at: now, sent: false };
  }
  return next;
}

/** Everything has to be sent again, because the server no longer has any of it. */
export const again = (items) => Object.fromEntries(Object.entries(items).map(([key, item]) => [key, { ...item, sent: false }]));

/** The server refuses anything longer than this. */
export const fits = ({ value }) => (JSON.stringify(value)?.length ?? 0) <= 10000;
/** As much as goes in one message. */
export function batch(list) {
  let room = 400000;
  return list.filter(fits).slice(0, 1500).filter((item) => (room -= JSON.stringify(item).length) > 0);
}

export const unsent = (items) => Object.entries(items).filter(([, item]) => !item.sent)
  .map(([key, { value, gone, at }]) => (gone ? { key, gone, at } : { key, value, at }));

/** Takes in the server's answer. `sent` is what this device had just sent. `whole` means the answer is everything there is. */
export function take(items, sent, answer, whole = false) {
  const times = new Map(sent.map((s) => [s.key, s.at]));
  const changedSince = (key) => items[key] && !items[key].sent && items[key].at !== times.get(key); // while waiting for the answer
  const next = whole ? Object.fromEntries(Object.entries(items).filter(([key]) => changedSince(key))) : { ...items };
  for (const { key, value, gone, at } of answer) {
    if (changedSince(key)) continue;
    if (gone) delete next[key]; else next[key] = { value, at, sent: true };
  }
  return next;
}

// Older tasks have the time they were made in their id.
const madeAt = (task) => task.made ?? (/^own-[0-9a-z]+$/.test(task.id) ? parseInt(task.id.slice(4), 36) : 0);

/** Items back into a day. Tasks ticked off on an earlier day are over, unless they were added again since. */
export function together(items, date) {
  const state = { date, done: {}, answered: {}, plan: {}, tasks: [], events: [], changed: {}, projects: {} };
  const over = ticked(items, date);
  for (const [key, { value, gone }] of Object.entries(items)) {
    if (gone) continue;
    const [list, ...rest] = key.split('/');
    if (list === 'task') state.tasks.push(value);
    else if (list === 'event') { if (!past(value, date)) state.events.push(value); }
    else if (list === 'project') state.projects[rest.join('/')] = value;
    else if (!LISTS[list]) state[list][rest.join('/')] = value;
    else {
      const [day, ...id] = rest;
      if (day === date) state[list][id.join('/')] = value;
    }
  }
  state.tasks = state.tasks.filter((t) => !(over.get(t.id) >= items[`task/${t.id}`].at)).sort((a, b) => madeAt(a) - madeAt(b) || (a.id < b.id ? -1 : 1));
  state.events.sort((a, b) => (a.id < b.id ? -1 : 1));
  return state;
}
