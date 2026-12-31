// What is remembered of a day: the to-dos you finished, the plan you made, what was on the calendar
// and the weather. It is written while the day goes on, so nothing depends on opening Araw in time.
import { shift } from './dates.js';
import { allDayOn, onDay } from './events.js';
import { same } from './journal.js';

const BACK = 30; // days it can still fill in afterwards
const clean = (value) => Object.fromEntries(Object.entries(value).filter(([, x]) => x !== undefined && x !== null && !(typeof x === 'object' && !Object.keys(x).length)));
const short = (text, most = 200) => (text && text.length > most ? `${text.slice(0, most - 1)}…` : text);

/** Only what you'd want to read back. Guests, links and descriptions stay with Google. */
const kept = ({ id, title, kind, start, end, ends, allDay, place, task }) => clean({ id, title: short(title), kind, ...(allDay ? { allDay } : { start, end: ends ?? end }), place: short(place, 100), task });
export const eventsOn = (events, date) => [...allDayOn(events, date), ...onDay(events, date)].slice(0, 60).map(kept);
export const weatherOf = (light, final) => (light?.high == null ? undefined : clean({ high: light.high, sunrise: light.sunrise, sunset: light.sunset, rains: light.rains?.map(({ start, end }) => ({ start, end })), final: final || undefined }));

/**
 * The record of the day that is going on. `before` is what it said so far. `events` is undefined while
 * the calendar can't be read, and then what was known stays.
 */
export function recordOf({ tasks, done, plan, steps = [], events, own = [], weather, now }, before = {}) {
  const at = (id) => before.done?.[id]?.at ?? now;
  const finished = tasks.filter((t) => done[t.id]);
  return clean({
    done: Object.fromEntries([
      ...finished.map((t) => [t.id, { title: short(t.title), minutes: t.minutes, at: at(t.id) }]),
      ...steps.map((s) => [s.id, { title: short(s.title), at: at(s.id), step: true }]),
    ]),
    plan: Object.fromEntries(tasks.filter((t) => plan[t.id] != null).map((t) => [t.id, { title: short(t.title), start: plan[t.id], minutes: t.minutes }])),
    events: events ?? [...new Map([...before.events ?? [], ...own].map((e) => [e.id, e])).values()],
    weather: weather ?? before.weather,
  });
}

const minuteOf = (time, date) => { const d = new Date(time); const key = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); return key === date ? d.getHours() * 60 + d.getMinutes() : undefined; };

/**
 * Fills in days that are over. `items` is what sync.js knows: to-dos finished and planned in the past month
 * are still in it. `last` is the last day this browser saved. days(date) is the record so far, events(date)
 * is what was on the calendar or undefined while that isn't known, and light(date) is its weather.
 * Returns the days that are new or fuller: { date: record }.
 */
export function fillIn({ items = {}, last, today, days, events, light }) {
  const found = {};
  const from = shift(today, -BACK);
  const on = (date) => (found[date] ??= structuredClone(days(date) ?? {}));
  const inRange = (date) => date >= from && date < today;
  const task = (id) => items[`task/${id}`]?.value ?? last?.tasks.find((t) => t.id === id);
  const tick = (date, id, at) => { const t = task(id); const day = inRange(date) && t && on(date); if (day && !day.done?.[id]) day.done = { ...day.done, [id]: clean({ title: short(t.title), minutes: t.minutes, at }) }; };
  const planned = (date, id, start) => { const t = task(id); const day = inRange(date) && t && Number.isFinite(start) && on(date); if (day && !day.plan?.[id]) day.plan = { ...day.plan, [id]: clean({ title: short(t.title), start, minutes: t.minutes }) }; };
  for (const [key, item] of Object.entries(items)) {
    const [, list, date, id] = key.match(/^(done|plan)\/(\d{4}-\d\d-\d\d)\/(.+)$/) ?? [];
    if (!list || item.gone) continue;
    if (list === 'plan') planned(date, id, item.value); else if (item.value) tick(date, id, minuteOf(item.at, date));
  }
  if (last?.date) { // the last day this browser was open, when it was never put away
    for (const id of Object.keys(last.done)) if (last.done[id]) tick(last.date, id);
    for (const [id, start] of Object.entries(last.plan)) planned(last.date, id, start);
  }
  // The calendar is only believed once, after the day is over, so a later clean-up of it changes nothing.
  for (let date = from; date < today; date = shift(date, 1)) {
    const day = found[date] ?? days(date);
    if (!day?.settled) {
      const list = events(date);
      if (list && (day || list.length)) Object.assign(on(date), { events: list, settled: true });
    }
    const sky = (found[date] ?? days(date)) && !(found[date] ?? days(date)).weather?.final && weatherOf(light(date), true);
    if (sky) on(date).weather = sky;
  }
  return Object.fromEntries(Object.entries(found).map(([date, day]) => [date, clean(day)]).filter(([date, day]) => !same(day, days(date))));
}
