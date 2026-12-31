export const round1 = (n: number) => Math.round(n * 10) / 10

export const formatWhole = (n: number) => Math.round(n).toLocaleString()

/** Set counts come in halves: 4 stays "4", 4.5 stays "4.5". */
export const formatSets = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/** "1 set", "4.5 sets" */
export const setsLabel = (n: number) => `${formatSets(n)} ${n === 1 ? 'set' : 'sets'}`

/** "1 workout", "3 workouts" */
export const countOf = (n: number, word: string) => `${formatWhole(n)} ${word}${n === 1 ? '' : 's'}`

/** Seconds as m:ss, or h:mm:ss from one hour up. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const pad = (n: number) => String(n).padStart(2, '0')
  const hours = Math.floor(s / 3600)
  const minutes = Math.floor((s % 3600) / 60)
  return `${hours ? `${hours}:${pad(minutes)}` : minutes}:${pad(s % 60)}`
}
