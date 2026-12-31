// Finds things by what they're called, for the search window. No page here, so it can be tested on its own.
import { DAY_END, DAY_START } from './time.js';

/** Lower case, with accents taken off, so "resume" finds "résumé". */
export const fold = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const wordsOf = (text) => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** How well one typed word fits: the start of a word in the title, then inside one, then anything else about it. */
function fit(word, title, titleWords, others) {
  if (titleWords[0]?.startsWith(word)) return 6;
  if (titleWords.some((w) => w.startsWith(word))) return 4;
  if (word.length > 2 && title.includes(word)) return 2;
  return others.some((w) => w.startsWith(word)) ? 1 : 0;
}

/**
 * The best matches first. Each thing has a `title`, maybe a `subject` that counts as much, and `words` it can also be found by.
 * Every typed word has to fit. Equal ones stay in the order they came in.
 */
export function find(query, things, most = 8) {
  const typed = wordsOf(query);
  if (!typed.length) return [];
  const scored = [];
  for (const thing of things) {
    const title = fold(`${thing.title} ${thing.subject ?? ''}`);
    const titleWords = wordsOf(title);
    const others = wordsOf(thing.words);
    const fits = typed.map((word) => fit(word, title, titleWords, others));
    if (fits.every(Boolean)) scored.push([fits.reduce((a, b) => a + b, 0) / typed.length + (title.startsWith(fold(query).trim()) ? 3 : 0), thing]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, most).map(([, thing]) => thing);
}

/** The minute meant by "6pm", "at 18:30" or "noon", if that is all that was typed and the sun is up for it. */
export function timeIn(query) {
  const text = fold(query).trim().replace(/^(?:at|go to)\s+/, '');
  if (text === 'noon') return 720;
  const [, hours, minutes = 0, half] = text.match(/^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/) ?? [];
  if (!hours || (!half && !text.includes(':'))) return null;
  let hour = Number(hours);
  if (half ? hour < 1 || hour > 12 : hour > 23) return null;
  if (half) hour = (hour % 12) + (half === 'pm' ? 12 : 0);
  else if (hour * 60 + +minutes < DAY_START) hour += 12; // "1:30" is after lunch
  const t = hour * 60 + Number(minutes);
  return t >= DAY_START && t <= DAY_END ? t : null;
}
