// Turns "call Lola Friday 7pm" into an event, and "buy load 10 min" or "essay due Friday 5pm" into a task.
import { addMonths, shift, weekday } from './dates.js';

const NUMBER = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const HALF_HOUR = /\b(?:for\s+)?half an? hour\b/i;
const AN_HOUR = /\b(?:for\s+)?an hour\b/i;
// "2 h", "1 hour 30 min", "1h30". A lone m has to touch its number, because "2 m of ribbon" is a length.
const HOURS = /\b(?:for\s+)?(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?:(?<=h)(\d{1,2})m?|\s*(?:and\s+)?(\d{1,2})\s*(?:minutes?|mins?|m))?\b/i;
const MINUTES = /\b(?:for\s+)?(?:(\d+(?:\.\d+)?)\s*(?:minutes?|mins?)|(\d+)m)\b/i;

// "at 5pm" is when something happens. "by 5pm" is when it has to be done.
const LEAD = '(?:\\b(at|from|by|due(?:\\s+(?:at|by))?|before)\\s+)?';
const RANGE = new RegExp(`${LEAD}\\b(\\d{1,2})(?::([0-5]\\d))?\\s*(am|pm)?\\s*(?:-|–|to|until)\\s*(\\d{1,2})(?::([0-5]\\d))?\\s*(am|pm)\\b`, 'i');
// "2pm-4", "13:00-14:30". Without am or pm it takes a colon on both sides, as "1-2" could be anything.
const HALF_RANGE = new RegExp(`${LEAD}\\b(\\d{1,2})(?::([0-5]\\d))?\\s*(am|pm)\\s*(?:-|–|to|until)\\s*(\\d{1,2})(?::([0-5]\\d))?\\b(?!\\s*(?:%|h\\b|hours?|hrs?|min|:))`, 'i');
const CLOCK_RANGE = new RegExp(`${LEAD}\\b([01]?\\d|2[0-3]):([0-5]\\d)\\s*(?:-|–|to|until)\\s*([01]?\\d|2[0-3]):([0-5]\\d)\\b`, 'i');
const LOOSE_RANGE = /\bfrom\s+(\d{1,2})(?::([0-5]\d))?\s*(?:-|–|to|until)\s*(\d{1,2})(?::([0-5]\d))?\b(?!\s*(?:%|h\b|hours?|hrs?|min|[a-z]?day))/i;
// Noon is often written 12nn, and midnight 12mn.
const NAMED_TIME = new RegExp(`${LEAD}\\b(?:12(?::00)?\\s*)?(noon|midday|midnight|(?<=12(?::00)?\\s*)(?:nn|mn))\\b`, 'i');
const TWELVE = new RegExp(`${LEAD}\\b(\\d{1,2})(?::([0-5]\\d))?\\s*(am|pm)\\b`, 'i');
const TWENTYFOUR = new RegExp(`${LEAD}\\b([01]?\\d|2[0-3]):([0-5]\\d)\\b`, 'i');
const BARE = /\b(at)\s+(\d{1,2})\b(?![\d:/%]|\s*[-–]?\s*eleven\b|[-–]\w)|\b(by|before)\s+(\d{1,2})(?=\s*(?:$|[,.]))/i; // 7-Eleven is a shop
const EVENING = /\b(tonight|evening|dinner|drinks|party|movie|concert)\b/i;
// "in 2 hours" is when it starts, and "2 hours" is how long it takes.
const FROM_NOW = /\bin\s+(?:(half) an? hour|(an) hour( and a half)?|(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?:\s*(?:and\s+)?(\d{1,2})\s*(?:minutes?|mins?|m))?|(\d{1,3})\s*(?:minutes?|mins?))\b/i;
// "tomorrow morning", "Friday night", "this afternoon", "at 7 in the morning". A "morning run" is just a run.
const PART = /\b((?:to(?:day|morrow)|(?:sun|mon|tues|wednes|thurs|fri|satur)day|sun|mon|tue|wed|thu|fri|sat)|this|in the)\s+(morning|afternoon|evening|night)\b(?!['’]s)/i;

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const NOT_A_TIME = '(?!\\s*(?:am|pm|nn|h\\b|hours?|hrs?|m\\b|min|:))';
const YEAR = '(?:,?\\s+(20[2-9]\\d)\\b)?';
const ON = '(?:\\b(on|by|due(?:\\s+(?:on|by))?|before)\\s+(?:the\\s+)?)?';
const TIME_NEXT = '(?=\\s+(?:at\\s+\\d|(?:from\\s+)?\\d{1,2}(?::\\d|\\s*(?:am|pm|nn|-|–))))';
// "Thursday's quiz" names the quiz, not the day to put it on.
const NEAR = new RegExp(`${ON}\\b(day after tomorrow|today|tonight|tomorrow)\\b(?!['’]s)`, 'i');
const LATER = /\bin\s+(an?|one|two|three|four|five|six|\d{1,2})\s+(day|week|month)s?\b/i;
const NAMED = /\b(?:(on|by|due(?:\s+(?:on|by))?|before|this|next)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b(?!['’]s)/i;
const SHORT = /\b(on|by|due(?:\s+(?:on|by))?|before|this|next)\s+(sun|mon|tue|wed|thu|fri|sat)(?:s|r|rs)?\b/i;
// On their own, "sat" and "sun" are also words, so they need a time after them.
const LONE = new RegExp(`(?<![\\p{L}\\p{N}'’-])()(mon|tue|wed|thu|fri|(?:sat|sun)${TIME_NEXT})(?:s|r|rs)?(?![\\p{L}\\p{N}'’-])`, 'iu');
const ISO = new RegExp(`${ON}\\b(\\d{4})-(\\d{2})-(\\d{2})\\b`, 'i');
const MONTH_DAY = new RegExp(`${ON}\\b${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b${NOT_A_TIME}${YEAR}`, 'i');
const DAY_MONTH = new RegExp(`${ON}\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b${YEAR}`, 'i');
const SLASHED = new RegExp(`(?:\\b(on|by|due(?:\\s+(?:on|by))?|before)\\s+(\\d{1,2})/(\\d{1,2})|()\\b(\\d{1,2})/(\\d{1,2})${TIME_NEXT})(?![\\d/])`, 'i');
const NTH = /\b(on|by|due(?:\s+(?:on|by))?|before)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b(?!\s+[a-z]+\s*(?:street|avenue|floor))/i;
const FINISH = /^(by|due|before)/i;

/** Whether dates are written day first where you are, as in 5/1 for the fifth of January. */
const DAY_FIRST = new Intl.DateTimeFormat().formatToParts().findIndex((p) => p.type === 'day') < new Intl.DateTimeFormat().formatToParts().findIndex((p) => p.type === 'month');

/** A real date, written "2027-01-05", or null for one like the 31st of February. */
function dateOf(year, month, day) {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = shift(start, day - 1);
  return date.slice(0, 7) === start.slice(0, 7) ? date : null;
}
/** The next time that day of the year comes around. */
function upcoming(month, day, today) {
  const year = Number(today.slice(0, 4));
  const date = dateOf(year, month, day);
  return date && date < today ? dateOf(year + 1, month, day) : date;
}

/** Finds a day in the text. Returns its date, whether it is a deadline, and the text without it. */
function findDay(text, today, dayFirst) {
  const cut = (match, date, lead, sameWeekday = false) => ({ date, sameWeekday, finish: FINISH.test(lead ?? ''), text: text.replace(match[0], ' ') });
  let match;
  if ((match = text.match(NEAR))) return cut(match, shift(today, { 'day after tomorrow': 2, tomorrow: 1 }[match[2].toLowerCase()] ?? 0), match[1]);
  if ((match = text.match(LATER))) {
    const count = NUMBER[match[1].toLowerCase()] ?? Number(match[1]);
    const unit = match[2].toLowerCase();
    return cut(match, unit === 'month' ? addMonths(today, count) : shift(today, count * (unit === 'week' ? 7 : 1)));
  }
  if ((match = text.match(NAMED) ?? text.match(SHORT) ?? text.match(LONE))) {
    const target = DAYS.findIndex((d) => d.startsWith(match[2].toLowerCase()));
    // "next Friday" is the one in next week, which starts on a Monday.
    if (match[1]?.toLowerCase() === 'next') return cut(match, shift(today, 7 - ((weekday(today) + 6) % 7) + ((target + 6) % 7)));
    const away = (target - weekday(today) + 7) % 7;
    return cut(match, shift(today, away), match[1], !away);
  }
  if ((match = text.match(ISO))) { const date = dateOf(match[2], Number(match[3]), Number(match[4])); if (date) return cut(match, date, match[1]); }
  const named = text.match(MONTH_DAY);
  if ((match = named ?? text.match(DAY_MONTH))) {
    const [month, day] = named ? [match[2], match[3]] : [match[3], match[2]];
    const number = MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1;
    const date = match[4] ? dateOf(match[4], number, Number(day)) : upcoming(number, Number(day), today);
    if (date) return cut(match, date, match[1]);
  }
  if ((match = text.match(SLASHED))) {
    const [a, b] = [match[2] ?? match[5], match[3] ?? match[6]].map(Number);
    const date = dayFirst ? upcoming(b, a, today) : upcoming(a, b, today);
    if (date) return cut(match, date, match[1]);
  }
  if ((match = text.match(NTH))) {
    const first = `${today.slice(0, 7)}-01`;
    const date = [0, 1, 2].map((n) => addMonths(first, n)).map((m) => dateOf(m.slice(0, 4), Number(m.slice(5, 7)), Number(match[2]))).find((d) => d && d >= today);
    if (date) return cut(match, date, match[1]);
  }
  return { date: null, text };
}

/** What goes on the to-do list. `wish` is the time that was typed, kept in case the calendar can't take it. */
export function asTask({ type, date, start, end, last, allDay, ...task }) {
  if (type === 'task') return task;
  return { ...task, minutes: allDay ? 30 : end - start, dueDate: date, wish: allDay ? { allDay } : { start, end } };
}

const to24 = (h, m, half) => ((h % 12) + (half.toLowerCase() === 'pm' ? 12 : 0)) * 60 + m;

/** The first time after `start` that a clock shows `end`. */
const until = (start, end) => start + ((((end - start) % 720) + 720) % 720 || 720);

/** "at 3" says neither am nor pm. Today that is the next one to come, and never the middle of the night. */
function likely(minutes, { now, elsewhere, evening, part }) {
  const early = minutes % 720;
  if (part === 'morning') return early || 720;
  if (part === 'afternoon') return early + 720;
  if (evening) return early < 300 && !elsewhere && now >= 1080 && early ? early + 1440 : early ? early + 720 : 1440;
  if (elsewhere) return early >= 480 ? early : early + 720; // eight to eleven are in the morning
  return early >= 360 && early > now ? early : early + 720;
}

/**
 * `now` is minutes since midnight and `today` a date. `dayFirst` is how 5/1 is read. usual(title): how long it takes when
 * the words don't say so, and then it is `guessed`.
 */
export function parse(input, now, today, { dayFirst = DAY_FIRST, usual = () => 30 } = {}) {
  const [, before, word] = input.match(PART) ?? [];
  const part = word?.toLowerCase();
  // "Sat morning" can only be a day, so it is spelled out for findDay, which isn't sure about "sat" by itself.
  const said = part ? input.replace(PART, /^(this|in the)$/i.test(before) ? ' ' : DAYS.find((d) => d.startsWith(before.toLowerCase())) ?? before) : input;
  const found = findDay(said.trim(), today, dayFirst);
  if (/^this$/i.test(before)) found.date ??= today;
  let { text } = found;
  const about = { now, elsewhere: Boolean(found.date && found.date !== today), evening: part === 'night' || (!['morning', 'afternoon'].includes(part) && EVENING.test(input)), part };
  let start = null;
  let end = null;
  let lead = '';
  let match;

  if ((match = text.match(RANGE)) && match[2] <= 12 && match[5] <= 12) {
    end = to24(+match[5], +(match[6] ?? 0), match[7]);
    start = to24(+match[2], +(match[3] ?? 0), match[4] ?? match[7]);
    if (start >= end && !match[4]) start -= 720; // "11-1pm" starts in the morning
    if (start < 0) { start += 1440; end += 1440; } // "10-6am" starts in the evening
  } else if ((match = text.match(HALF_RANGE)) && match[2] >= 1 && match[2] <= 12 && match[5] >= 1 && match[5] <= 12) {
    start = to24(+match[2], +(match[3] ?? 0), match[4]);
    end = until(start, match[5] * 60 + +(match[6] ?? 0));
  } else if ((match = text.match(CLOCK_RANGE))) {
    start = +match[2] * 60 + +match[3];
    end = +match[4] * 60 + +match[5];
    if ([match[2], match[4]].every((hour) => hour >= 1 && hour <= 12 && !hour.startsWith('0'))) { start = likely(start, about); end = until(start, end); }
  } else if ((match = text.match(NAMED_TIME))) {
    lead = match[1];
    start = /^(midnight|mn)$/i.test(match[2]) ? 1440 : 720;
  } else if ((match = text.match(TWELVE)) && match[2] >= 1 && match[2] <= 12) {
    lead = match[1];
    start = to24(+match[2], +(match[3] ?? 0), match[4]);
  } else if ((match = text.match(LOOSE_RANGE)) && match[1] >= 1 && match[1] <= 12 && match[3] >= 1 && match[3] <= 12) {
    start = likely(match[1] * 60 + +(match[2] ?? 0), about);
    end = until(start, match[3] * 60 + +(match[4] ?? 0));
  } else if ((match = text.match(TWENTYFOUR))) {
    lead = match[1];
    start = +match[2] * 60 + +match[3];
    if (match[2] >= 1 && match[2] <= 12 && !match[2].startsWith('0')) start = likely(start, about);
  } else if ((match = text.match(BARE)) && (match[2] ?? match[4]) >= 1 && (match[2] ?? match[4]) <= 12) {
    lead = match[3];
    start = likely((match[2] ?? match[4]) * 60, about);
  } else if (!found.date && (match = text.match(FROM_NOW))) {
    const away = match[1] ? 30 : match[2] ? (match[3] ? 90 : 60) : match[4] ? match[4] * 60 + Number(match[5] ?? 0) : Number(match[6]);
    start = Math.round((now + away) / 5) * 5;
  } else match = null;
  if (match) text = text.replace(match[0], ' ');

  if (start != null && start < 300 && /\btonight\b/i.test(input)) { start += 1440; end &&= end + 1440; } // "tonight 1am"

  let minutes = 0;
  const spend = (pattern, count) => { const m = text.match(pattern); if (m) { minutes += count(m); text = text.replace(m[0], ' '); } };
  spend(HALF_HOUR, () => 30);
  spend(AN_HOUR, () => 60);
  spend(HOURS, (m) => m[1] * 60 + Number(m[2] ?? m[3] ?? 0));
  spend(MINUTES, (m) => Number(m[1] ?? m[2]));
  minutes = Math.round(minutes);

  if (minutes > 1440) return { error: 'That is longer than a day. Try splitting it up.' };

  const allDay = /\ball[- ]day\b/i.test(text);
  if (allDay) text = text.replace(/\ball[- ]day\b/i, ' ');

  const title = text.replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s,-]+$/g, '').slice(0, 80);
  if (!title) return { error: 'Give it a name, like “call Lola 7pm”.' };
  const name = title[0].toUpperCase() + title.slice(1);

  if (allDay) return { type: 'event', title: name, allDay, date: found.date ?? today, last: found.date ?? today };

  const finish = start != null && end == null && (found.finish || FINISH.test(lead ?? ''));
  if (start == null || finish) {
    if (minutes > 480) return { error: 'That is longer than 8 hours. Try splitting it up.' };
    const task = { type: 'task', title: name, minutes: Math.max(5, minutes || usual(name)), ...(!minutes && { guessed: true }) };
    // "tomorrow morning" is before noon, and "tomorrow afternoon" before six.
    const by = found.date && { morning: 720, afternoon: 1080 }[part];
    if (!finish) return { ...task, ...(found.date && { dueDate: found.date }), ...(by && { dueTime: by }) };
    const gone = start <= now && (found.sameWeekday ? 7 : !found.date && 1); // "by 5pm", said at six, is tomorrow
    return { ...task, dueDate: shift(found.date ?? today, gone || 0), dueTime: Math.min(start, 1439) };
  }
  const guessed = end == null && !minutes;
  end ??= start + (minutes || usual(name));
  if (end <= start) end += 1440; // "10pm-1am" ends the next day
  // "Friday 9am", said on a Friday afternoon, means the next one, and "6am", said at night, means tomorrow.
  const skip = found.sameWeekday && start <= now ? 7 : !found.date && end <= now ? 1 : 0;
  // Midnight tonight is the start of tomorrow.
  const over = Math.floor(start / 1440);
  return { type: 'event', title: name, date: shift(found.date ?? today, skip + over), start: start - over * 1440, end: end - over * 1440, ...(guessed && { guessed }) };
}
