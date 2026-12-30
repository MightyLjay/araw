// Times are minutes since midnight, so 7:40 am is 460.
export const DAY_START = 6 * 60;
export const DAY_END = 23 * 60;
export const SPAN = DAY_END - DAY_START;

export const at = (h, m = 0) => h * 60 + m;
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const percent = (t) => ((clamp(t, DAY_START, DAY_END) - DAY_START) / SPAN) * 100;

export function clock(t) {
  const h = Math.floor(t / 60) % 24;
  const m = Math.round(t % 60);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** 80 -> "1 hour 20 minutes" */
export function duration(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return plural(m, 'minute');
  return m ? `${plural(h, 'hour')} ${plural(m, 'minute')}` : plural(h, 'hour');
}

/** 80 -> "1 h 20 min" */
export function shortDuration(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ') || '0 min';
}
