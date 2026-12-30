// Calendar events, wherever they come from. An event has a date and minutes since that midnight,
// so one that runs past midnight simply ends after 1440. All-day events have a last day instead.
import { daysBetween, shift } from './dates.js';

const DAY = 1440;

/** What the calendar holds once your own changes are laid over it. */
export const applied = (events, { events: own, changed }) => [
  ...events.flatMap((e) => (changed[e.id] === null ? [] : [changed[e.id] ? { ...e, ...changed[e.id] } : e])),
  ...own,
];

/** Timed events on a day, cut to fit it. `ends` is where it really ends, and `whole` the event as it really is. */
export const onDay = (events, date) => events.flatMap((e) => {
  if (e.allDay) return [];
  const away = daysBetween(e.date, date) * DAY;
  const start = Math.max(0, e.start - away);
  const end = Math.min(DAY, e.end - away);
  return end > start ? [{ ...e, start, end, ends: e.end - away, whole: e }] : [];
}).sort((a, b) => a.start - b.start || b.end - a.end);

export const allDayOn = (events, date) => events.filter((e) => e.allDay && e.date <= date && (e.last ?? e.date) >= date);

/** Puts events that overlap side by side. Ones shorter than `least` are drawn that long, so they can be read. */
export function lanes(list, least = 0) {
  const foot = (e) => Math.max(e.end, Math.min(e.start + least, DAY));
  const placed = [];
  let group = [];
  let until = 0;
  const close = () => { const count = Math.max(...group.map((g) => g.lane)) + 1; for (const g of group) g.lanes = count; group = []; until = 0; };
  for (const event of list) {
    if (group.length && event.start >= until) close();
    const taken = group.filter((g) => foot(g.event) > event.start).map((g) => g.lane);
    let lane = 0;
    while (taken.includes(lane)) lane++;
    const item = { event, lane, lanes: 1, until: foot(event) };
    group.push(item);
    placed.push(item);
    until = Math.max(until, item.until);
  }
  if (group.length) close();
  return placed;
}

/** Minutes taken up between two times, counting overlaps once. */
export function busy(list, from, to) {
  let total = 0;
  let cursor = from;
  for (const e of [...list].sort((a, b) => a.start - b.start)) {
    const start = Math.max(cursor, e.start);
    const end = Math.min(to, e.end);
    if (end > start) { total += end - start; cursor = end; }
  }
  return total;
}

/** Moves saved events along when the sample week moves to a new week. */
export function rebase(state, date) {
  const by = state.date ? daysBetween(state.date, date) : 0;
  const move = (e) => e && { ...e, ...(e.date && { date: shift(e.date, by) }), ...(e.last && { last: shift(e.last, by) }) };
  return { ...state, date, events: state.events.map((e) => move({ date: state.date ?? date, ...e })), changed: Object.fromEntries(Object.entries(state.changed).map(([id, e]) => [id, move(e)])) };
}
