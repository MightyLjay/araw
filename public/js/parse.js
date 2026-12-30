// Turns "call Lola Friday 7pm" into an event and "buy load 10 min" into a task.
import { addMonths, shift, weekday } from './dates.js';

const DURATION = /\b(?:for\s+)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/gi;
const RANGE = /\b(?:at\s+|from\s+)?(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?\s*(?:-|–|to|until)\s*(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b/i;
const TWELVE = /\b(?:at\s+)?(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b/i;
const TWENTYFOUR = /\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/;
const BARE = /\bat\s+(\d{1,2})\b/i;

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const NOT_A_TIME = '(?!\\s*(?:am|pm|h\\b|hours?|hrs?|m\\b|min|:))';
// "Thursday's quiz" names the quiz, not the day to put it on.
const NEAR = /\b(?:(?:on|by|due)\s+)?(today|tonight|tomorrow)\b(?!['’]s)/i;
const NAMED = /\b(?:(on|by|due|this|next)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b(?!['’]s)/i;
const SHORT = /\b(on|by|due|this|next)\s+(sun|mon|tue|wed|thu|fri|sat)(?:s|r|rs)?\b/i;
const MONTH_DAY = new RegExp(`\\b(?:(?:on|by|due)\\s+)?${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b${NOT_A_TIME}`, 'i');
const DAY_MONTH = new RegExp(`\\b(?:(?:on|by|due)\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH}\\b`, 'i');

/** Finds a day in the text. Returns its date, and the text without it. */
function findDay(text, today) {
  const cut = (match, date, sameWeekday = false) => ({ date, sameWeekday, text: text.replace(match[0], ' ') });
  let match;
  if ((match = text.match(NEAR))) return cut(match, shift(today, match[1].toLowerCase() === 'tomorrow' ? 1 : 0));
  if ((match = text.match(NAMED) ?? text.match(SHORT))) {
    const target = DAYS.findIndex((d) => d.startsWith(match[2].toLowerCase()));
    const away = (target - weekday(today) + 7) % 7;
    const next = match[1]?.toLowerCase() === 'next';
    return cut(match, shift(today, away + (next ? 7 : 0)), !away && !next);
  }
  const named = text.match(MONTH_DAY);
  if ((match = named ?? text.match(DAY_MONTH))) {
    const [month, day] = named ? [match[1], match[2]] : [match[2], match[1]];
    const date = `${today.slice(0, 4)}-${String(MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (day < 1 || day > 31 || shift(`${date.slice(0, 8)}01`, day - 1) !== date) return { date: null, text };
    return cut(match, date < today ? addMonths(date, 12) : date);
  }
  return { date: null, text };
}

/** What goes on the to-do list. `wish` is the time that was typed, kept in case the calendar can't take it. */
export function asTask({ type, date, start, end, last, allDay, ...task }) {
  if (type === 'task') return task;
  return { ...task, minutes: allDay ? 30 : end - start, dueDate: date, wish: allDay ? { allDay } : { start, end } };
}

const to24 = (h, m, half) => ((h % 12) + (half.toLowerCase() === 'pm' ? 12 : 0)) * 60 + m;

export function parse(input, now, today) {
  const found = findDay(input.trim(), today);
  let { text } = found;
  let start = null;
  let end = null;
  let match;

  if ((match = text.match(RANGE)) && match[1] <= 12 && match[4] <= 12) {
    end = to24(+match[4], +(match[5] ?? 0), match[6]);
    start = to24(+match[1], +(match[2] ?? 0), match[3] ?? match[6]);
    if (start >= end && !match[3]) start -= 720; // "11-1pm" starts in the morning
  } else if ((match = text.match(TWELVE)) && match[1] >= 1 && match[1] <= 12) {
    start = to24(+match[1], +(match[2] ?? 0), match[3]);
  } else if ((match = text.match(TWENTYFOUR))) {
    start = +match[1] * 60 + +match[2];
  } else if ((match = text.match(BARE)) && match[1] >= 1 && match[1] <= 12) {
    const morning = (match[1] % 12) * 60;
    start = morning >= 360 && morning > now ? morning : morning + 720; // "at 3" is never the middle of the night
  } else match = null;
  if (match) text = text.replace(match[0], ' ');

  let minutes = 0;
  text = text.replace(DURATION, (_, n, unit) => {
    minutes += /^h/i.test(unit) ? n * 60 : +n;
    return ' ';
  });
  minutes = Math.round(minutes);

  const allDay = /\ball[- ]day\b/i.test(text);
  if (allDay) text = text.replace(/\ball[- ]day\b/i, ' ');

  const title = text.replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s,-]+$/g, '').slice(0, 80);
  if (!title) return { error: 'Give it a name, like “call Lola 7pm”.' };
  const name = title[0].toUpperCase() + title.slice(1);

  if (allDay) return { type: 'event', title: name, allDay, date: found.date ?? today, last: found.date ?? today };
  if (start == null) {
    if (minutes > 480) return { error: 'That is longer than 8 hours. Try splitting it up.' };
    return { type: 'task', title: name, minutes: Math.max(5, minutes || 30), ...(found.date && { dueDate: found.date }) };
  }
  end ??= start + (minutes || 30);
  if (end <= start) end += 1440; // "10pm-1am" ends the next day
  // "Friday 9am", said on a Friday afternoon, means the next one.
  const date = found.sameWeekday && start <= now ? shift(found.date, 7) : found.date ?? today;
  return { type: 'event', title: name, date, start, end };
}
