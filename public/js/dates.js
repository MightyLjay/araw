// Days are written as "2026-12-29" and counted in UTC, so a clock change never skips or repeats one.
const DAY = 864e5;
const utc = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const toKey = (ms) => new Date(ms).toISOString().slice(0, 10);

/** The day a moment falls on, by the clock on the wall. */
export const keyOf = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
export const shift = (key, days) => toKey(utc(key) + days * DAY);
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / DAY);
/** 0 is Sunday. */
export const weekday = (key) => new Date(utc(key)).getUTCDay();
export const weekStart = (key, first = 1) => shift(key, -((weekday(key) - first + 7) % 7));
export const daysFrom = (key, count) => Array.from({ length: count }, (_, i) => shift(key, i));

export const monthOf = (key) => key.slice(0, 7);
export const monthStart = (key) => `${monthOf(key)}-01`;
export function addMonths(key, count) {
  const [y, m, d] = key.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + count + 1, 0)).getUTCDate();
  return toKey(Date.UTC(y, m - 1 + count, Math.min(d, last)));
}
/** Whole weeks that cover the month. */
export function monthDays(key, first = 1) {
  const from = weekStart(monthStart(key), first);
  const next = addMonths(monthStart(key), 1);
  return daysFrom(from, Math.ceil(daysBetween(from, next) / 7) * 7);
}

const formats = new Map(); // setting one up is slow, and a day is written out hundreds of times
function format(options) {
  const name = JSON.stringify(options);
  if (!formats.has(name)) formats.set(name, new Intl.DateTimeFormat('en', { timeZone: 'UTC', ...options }));
  return formats.get(name);
}
export const say = (key, options) => format(options).format(new Date(utc(key)));
export const dayName = (key) => say(key, { weekday: 'long' });
/** "Friday" within a week, "Jan 9" after that, and "Dec 20, 2027" when that is far off. */
export const nearName = (key, today) => {
  const away = daysBetween(today, key);
  return away === 0 ? 'today' : away === 1 ? 'tomorrow' : away === -1 ? 'yesterday' : away > 1 && away < 7 ? dayName(key) : say(key, { month: 'short', day: 'numeric', ...(Math.abs(away) > 90 && key.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) });
};
