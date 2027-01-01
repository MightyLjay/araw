// What quick add makes of the words so far, shown while you type and before anything is added.
import { daysBetween, nearName, say } from './dates.js';
import { onDay } from './events.js';
import { overlapping } from './planner.js';
import { parse } from './parse.js';
import { clock, shortDuration } from './time.js';

/** "today", "Friday", or "Thu, Jan 7" when a weekday alone would be the wrong week. */
const dayOf = (key, today) => (daysBetween(today, key) < 7 ? nearName(key, today) : `${say(key, { weekday: 'short' })}, ${nearName(key, today)}`);

/**
 * Nothing for an empty box, { problem } when it can't be read yet, or else the title, when it is, and what is in the way.
 * `slot` is the place it would take on the calendar. `usual` is for parse().
 */
export function reading(text, { now, today, events, usual }) {
  if (!text.trim()) return null;
  const { error, type, title, ...found } = parse(text, now, today, { usual });
  if (error) return { problem: error };
  if (type === 'task') {
    const { minutes, guessed, dueDate, dueTime } = found;
    const parts = [!guessed && shortDuration(minutes), dueDate && `due ${dayOf(dueDate, today)}${dueTime ? `, ${clock(dueTime)}` : ''}`].filter(Boolean);
    return { kind: 'task', title, when: parts.join(', ') || 'on your to-do list' };
  }
  const { date, start, end, allDay } = found;
  const slot = { title, date, start, end, allDay };
  const clash = !allDay && overlapping(slot, onDay(events, date));
  return { kind: 'event', title, slot, when: `on your calendar ${dayOf(date, today)}, ${allDay ? 'all day' : `${clock(start)} to ${clock(end)}`}`, clash: clash ? `overlaps ${clash.noun ?? clash.title}` : null };
}
