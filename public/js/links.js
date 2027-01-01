// What belongs together: a workout finishes the to-do it was for, and a to-do and a habit of the same name are one thing.
import { daysBetween, keyOf } from './dates.js';
import { fold, wordsOf } from './find.js';

const set = (words) => new Set(words.split(' '));
const GYM = set('gym workout workouts exercise cardio lifting');
const PARTS = set('push pull leg legs upper lower full body chest back arm arms shoulder shoulders core glutes abs');
const AROUND = set('go going to the at my a do hit and in session day time morning afternoon evening quick short long light heavy easy strength weight weights training work out mag punta sa ng');
const TWO = /\b(work out|(strength|weight|weights|cardio) training)\b/;

/**
 * Whether a to-do, habit or event is going to the gym, as in "Gym", "leg day" or "push workout". "Pay the gym" isn't.
 * `names` are what your own workouts and routines are called.
 */
export function isTraining(title, names = []) {
  const words = wordsOf(title);
  const text = words.join(' ');
  if (!text) return false;
  if (names.some((name) => wordsOf(name).join(' ') === text)) return true;
  const own = new Set(names.flatMap(wordsOf));
  return words.every((w) => GYM.has(w) || PARTS.has(w) || AROUND.has(w) || own.has(w))
    && (words.some((w) => GYM.has(w)) || TWO.test(text) || (PARTS.has(words[0]) && words.at(-1) === 'day'));
}

/** Whether two names stand for the same thing to do. */
export const sameThing = (a, b, names) => fold(a).trim() === fold(b).trim() || (isTraining(a, names) && isTraining(b, names));

/** How long your workouts usually take, in minutes, or an hour when there are none yet. */
export function usualWorkout(workouts) {
  const lengths = workouts.slice(-10).map((w) => (w.end - w.start) / 60000).filter((m) => m >= 10 && m <= 240).sort((a, b) => a - b);
  return lengths.length ? Math.round(lengths[Math.floor(lengths.length / 2)] / 5) * 5 : 60;
}

/** The day a to-do is for, as far as it has one. One with only a deadline can be done on any day before it. */
const dayOf = (t) => (t.at ?? t.missed)?.date ?? (t.wish ? t.dueDate : undefined);

/**
 * The first workout that finishes a to-do, as { task, workout, day }, or nothing. A to-do has to be older than the
 * workout. `task.workout` is the one that finished it before, so that taking the tick back stays taken back.
 */
export function finishedBy({ workouts, tasks, done, today, names }) {
  const used = new Set(tasks.map((t) => t.workout));
  for (const workout of workouts) {
    const began = new Date(workout.start);
    const day = keyOf(began);
    if (used.has(workout.id) || daysBetween(day, today) > 7) continue;
    const away = (t) => { const start = (t.at ?? t.missed ?? t.wish)?.start; return start == null ? 1440 : Math.abs(start - began.getHours() * 60 - began.getMinutes()); };
    const fits = (t) => { const on = dayOf(t); return on ? on === day : t.dueDate ? day <= t.dueDate : day === today; };
    const [task] = tasks.filter((t) => t.made <= workout.end && !done[t.id] && fits(t) && isTraining(t.title, names)).sort((a, b) => away(a) - away(b));
    if (task) return { task, workout, day };
  }
}

/** When you go to the gym next, as far as a to-do says so: { id, date, start }. */
export function nextTraining({ tasks, done, today, now, names }) {
  const [next] = tasks.filter((t) => t.at && !done[t.id] && (t.at.date > today || t.at.allDay || t.at.end > now) && isTraining(t.title, names))
    .sort((a, b) => a.at.date.localeCompare(b.at.date) || (a.at.start ?? 0) - (b.at.start ?? 0));
  return next && { id: next.id, date: next.at.date, start: next.at.allDay ? undefined : next.at.start };
}
