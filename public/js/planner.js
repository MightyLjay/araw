// Works out free time and fits tasks into it.
import { DAY_START } from './time.js';

const BUFFER = 10; // minutes kept clear on each side of an event
const SHORTEST = 10;
const PLAN_UNTIL = 23 * 60;

const roundUp = (t, step = 5) => Math.ceil(t / step) * step;

/**
 * How long a to-do takes, if you said so. Without that it is undefined, and its `minutes` only serve to find a time for it.
 * Older to-dos don't know whether it was said, and half an hour was the guess.
 */
export const lasting = (task) => (task.wish?.allDay || (task.guessed ?? (task.custom && task.minutes === 30)) ? undefined : task.minutes);

/** Tasks with their planned start and end, in time order. */
export function planned(tasks, plan) {
  return tasks
    .filter((task) => plan[task.id] != null)
    .map((task) => ({ ...task, start: plan[task.id], end: plan[task.id] + task.minutes }))
    .sort((a, b) => a.start - b.start);
}

/** Free stretches from `from` until the end of the plannable day. */
export function freeTime(events, slots, from, until = PLAN_UNTIL) {
  const busy = [
    ...events.map((e) => [e.start - BUFFER, e.end + BUFFER]),
    ...slots.map((s) => [s.start, s.end]),
  ].sort((a, b) => a[0] - b[0]);

  const gaps = [];
  let cursor = roundUp(Math.max(from, DAY_START));
  for (const [start, end] of busy) {
    if (start - cursor >= SHORTEST) gaps.push({ start: cursor, end: Math.min(start, until) });
    cursor = Math.max(cursor, roundUp(end));
    if (cursor >= until) break;
  }
  if (until - cursor >= SHORTEST) gaps.push({ start: cursor, end: until });
  return gaps.filter((g) => g.end - g.start >= SHORTEST);
}

/** Due today first, then by day, then tasks with no date. Longer ones first when tied. */
export function byUrgency(a, b) {
  const rank = (t) => (t.due != null ? 0 : t.rank ?? 9);
  return rank(a) - rank(b) || (a.due ?? 0) - (b.due ?? 0) || b.minutes - a.minutes;
}

/** First start time that fits the task before it is due, or null. */
export function findSlot(task, events, slots, from) {
  const limit = task.due > from ? task.due : Infinity; // once it is late, any time is better than none
  const gap = freeTime(events, slots, from).find((g) => Math.min(g.end, limit) - g.start >= task.minutes);
  return gap ? gap.start : null;
}

/**
 * Fits every open task into the time left. Slots still ahead are kept.
 * Slots that have passed are given a new time.
 */
export function planDay({ tasks, done, plan, events, now }) {
  const open = tasks.filter((t) => !done[t.id]);
  const next = {};
  for (const task of tasks) {
    const start = plan[task.id];
    if (start != null && (done[task.id] || start + task.minutes > now)) next[task.id] = start;
  }
  const noRoom = [];
  for (const task of open.filter((t) => next[t.id] == null).sort(byUrgency)) {
    const start = findSlot(task, events, planned(tasks, next), now);
    if (start == null) noRoom.push(task);
    else next[task.id] = start;
  }
  return { plan: next, noRoom };
}

export const overlapping = (item, events) => events.find((e) => e.id !== item.id && item.start < e.end && e.start < item.end);
