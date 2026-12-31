export const DAY_MS = 86_400_000

const pad = (n: number) => String(n).padStart(2, '0')

/** The local calendar day of a moment, as YYYY-MM-DD. */
export function dayKey(time: number): string {
  const d = new Date(time)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Local midnight of a YYYY-MM-DD day. */
export function parseDay(key: string): number {
  const [year = 1970, month = 1, day = 1] = key.split('-').map(Number)
  return new Date(year, month - 1, day).getTime()
}

/** The same time of day on another YYYY-MM-DD day. */
export function moveToDay(time: number, key: string): number {
  const [year = 1970, month = 1, day = 1] = key.split('-').map(Number)
  return new Date(time).setFullYear(year, month - 1, day)
}

export const startOfDay = (time: number) => parseDay(dayKey(time))

/** "today", "yesterday" or "5 days ago", counted in calendar days. */
export function daysAgoLabel(time: number, now: number): string {
  // Rounding absorbs the 23 and 25 hour days around daylight saving changes.
  const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY_MS)
  if (days <= 0) return 'today'
  return days === 1 ? 'yesterday' : `${days} days ago`
}

export const formatDate = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

export const formatShortDate = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export const formatLongDate = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
