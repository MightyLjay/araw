// Finding any day again: by its date, by the words on its page, by what you finished or went to,
// and by itself, when it was a month or some years ago today.
import { addMonths, daysBetween, say, shift, weekday } from './dates.js';
import { fold, wordsOf } from './find.js';
import { clock } from './time.js';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
/** Which name of a list the word is short for: at least three letters of it. */
const nameIn = (list, word) => (word.length > 2 ? list.findIndex((name) => name.startsWith(word) || (word === 'sept' && name === 'september')) : -1);
const real = (y, m, d) => { const key = [y, m, d].map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-'); return m <= 12 && d && d <= 31 && shift(key, 0) === key ? key : null; };

/**
 * The days meant by "Dec 24", "24 December 2025", "yesterday", "last Monday" or "3 weeks ago", if that is all that
 * was typed. When it could be two days, the nearest one comes first.
 */
export function daysIn(query, today) {
  const text = fold(query).trim().replace(/[,.]/g, ' ').replace(/\s+/g, ' ').replace(/^(?:on|open|go to) /, '');
  const near = (...keys) => [...new Set(keys.filter(Boolean))].sort((a, b) => Math.abs(daysBetween(today, a)) - Math.abs(daysBetween(today, b)) || a.localeCompare(b));
  if (text in { today: 1, yesterday: 1, tomorrow: 1 }) return [shift(today, { today: 0, yesterday: -1, tomorrow: 1 }[text])];
  const [, y, m, d] = text.match(/^(\d{4})-(\d\d?)-(\d\d?)$/) ?? [];
  if (y) return near(real(+y, +m, +d));
  const [, count, unit] = text.match(/^(\w+) (day|week|month|year)s? ago$/) ?? [];
  const many = NUMBERS[count] ?? (/^\d{1,4}$/.test(count ?? '') ? +count : 0);
  if (many) return [unit === 'day' ? shift(today, -many) : unit === 'week' ? shift(today, -7 * many) : addMonths(today, -many * (unit === 'year' ? 12 : 1))];
  const [, side, name] = text.match(/^(?:(last|next) )?([a-z]+)$/) ?? [];
  const which = name ? nameIn(WEEK, name) : -1;
  if (which >= 0) {
    const ahead = (which - weekday(today) + 7) % 7;
    const [before, after] = [shift(today, ahead - 7), shift(today, ahead || 7)];
    return side === 'last' ? [before] : side === 'next' ? [after] : [...(ahead ? [] : [today]), before, ...(ahead ? [after] : [])];
  }
  const [, a, b, c, year] = text.match(/^(?:([a-z]+) (\d{1,2})(?:st|nd|rd|th)?|(\d{1,2}(?:st|nd|rd|th)? (?:of )?[a-z]+))(?: (\d{4}))?$/) ?? [];
  const [, turned, word] = c?.match(/^(\d+)\D* ([a-z]+)$/) ?? [];
  const month = nameIn(MONTHS, a ?? word ?? '') + 1;
  if (!month) return [];
  const date = +(b ?? turned);
  if (year) return near(real(+year, month, date));
  const now = +today.slice(0, 4);
  return near(...[now - 1, now, now + 1].map((n) => real(n, month, date))).slice(0, 2);
}

const LETTER = /[\p{L}\p{N}]/u;
/** Where a word starts in a text, or -1. Languages without spaces, such as Japanese, have words anywhere. */
function whereIs(word, text) {
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) if (!at || !LETTER.test(text[at - 1]) || !/^[a-z0-9]/.test(word)) return at;
  return -1;
}
/** The part of a text around the first typed word, as [before, the word, after]. */
function around(text, words) {
  const whole = fold(text);
  const [at, word] = words.map((w) => [whereIs(w, whole), w]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0])[0] ?? [];
  if (at === undefined) return [text.slice(0, 120), '', ''];
  let [start, end] = [at, at + word.length];
  if (whole.length !== text.length || fold(text.slice(start, end)) !== word) { // some letters are longer or shorter without their accents
    const from = [];
    let place = 0;
    for (const letter of text) { for (let i = fold(letter).length; i > 0; i--) from.push(place); place += letter.length; }
    [start, end] = [from[at], from[at + word.length] ?? text.length];
  }
  const first = start > 50 ? text.indexOf(' ', start - 44) + 1 || start : 0;
  const flat = (part) => part.replace(/\s+/g, ' ');
  return [`${first ? '…' : ''}${flat(text.slice(Math.min(first, start), start))}`, text.slice(start, end), `${flat(text.slice(end, end + 110))}${text.length > end + 110 ? '…' : ''}`];
}

const folded = new WeakMap(); // a page only has to be made ready for searching once
const readyOf = (page, words) => { if (!folded.has(page)) folded.set(page, fold(words())); return folded.get(page); };
const allText = (entry) => [entry.text, ...(entry.also ?? []).map((x) => x.text)].filter(Boolean).join('\n');
const dayLong = (date, today) => say(date, { weekday: 'long', month: 'long', day: 'numeric', ...(date.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) });

/**
 * The days that all the typed words fit. `entries` and `records` are the [date, page] of what you wrote and what is
 * remembered. Pages come first, then what you did and went to, each once, with the last time first.
 * Returns { found, all }: at most `most` results, and how many there are. Each is { date, kind, title, detail },
 * where detail can be [before, the word found, after].
 */
export function searchDays(query, { entries, records, today, most = 30 }) {
  const words = wordsOf(query);
  if (!words.length || words.join('').length < 2) return { found: [], all: 0 };
  const newest = (list) => list.toSorted((a, b) => (a[0] < b[0] ? 1 : -1));
  const pages = newest(entries).filter(([, page]) => { const text = readyOf(page, () => allText(page)); return words.every((w) => whereIs(w, text) >= 0); });
  const once = new Map();
  for (const [date, day] of newest(records)) {
    if (date >= today) continue; // today is already searched as it is now
    const things = [...Object.values(day.done ?? {}).map((d) => ({ ...d, kind: 'did' })), ...(day.events ?? []).map((e) => ({ ...e, about: e.place }))];
    if (!things.length || !words.every((w) => whereIs(w, readyOf(day, () => things.map((t) => `${t.title} ${t.about ?? ''}`).join('\n'))) >= 0)) continue;
    for (const thing of things) {
      const name = fold(`${thing.title} ${thing.about ?? ''}`);
      if (!words.every((w) => whereIs(w, name) >= 0)) continue;
      const key = `${thing.kind === 'did'} ${fold(thing.title)}`;
      const before = once.get(key);
      if (!before) once.set(key, { date, thing, more: 0, last: date }); else if (before.last !== date) { before.more++; before.last = date; }
    }
  }
  const found = pages.slice(0, most).map(([date, page]) => ({ date, kind: 'page', title: dayLong(date, today), detail: around(allText(page), words) }));
  const things = [...once.values()].slice(0, most - found.length).map(({ date, thing, more }) => ({
    date, kind: thing.kind ?? 'personal', title: thing.title,
    detail: [`${thing.kind === 'did' ? 'Done on ' : ''}${dayLong(date, today)}`, thing.kind !== 'did' && !thing.allDay && clock(thing.start), thing.about, more && `and ${more} ${more === 1 ? 'day' : 'days'} before`].filter(Boolean).join(', '),
  }));
  return { found: [...found, ...things], all: pages.length + once.size };
}

/** The same date in earlier years, and a month ago, if you wrote on it or kept a photo. entry(date) is a page, and `dates` are the days that have one. */
export function onThisDay(date, dates, entry) {
  const oldest = dates.toSorted()[0];
  if (!oldest) return [];
  const found = [];
  const add = (day, when) => { const { text = '', photo } = entry(day) ?? {}; if (text || photo) found.push({ date: day, when, text, ...(photo && { photo }) }); };
  add(addMonths(date, -1), 'A month before');
  for (let years = 1; years <= 100 && addMonths(date, -12 * years) >= oldest; years++) add(addMonths(date, -12 * years), years === 1 ? 'A year before' : `${years} years before`);
  return found;
}
