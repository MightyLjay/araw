/** A rest countdown. Storing the end time keeps it right even if the phone sleeps. */
export type Rest = { end: number; totalSeconds: number }

/** How long "Rest over" stays on screen. */
export const REST_OVER_SECONDS = 10

export const startRest = (seconds: number, now: number): Rest => ({
  end: now + seconds * 1000,
  totalSeconds: seconds,
})

/** Adds or removes seconds. Adding time after the rest is over starts a fresh, short rest. */
export function adjustRest(rest: Rest, seconds: number, now: number): Rest {
  if (seconds > 0 && rest.end <= now) return startRest(seconds, now)
  const end = Math.max(now, rest.end + seconds * 1000)
  return { end, totalSeconds: Math.max(rest.totalSeconds, (end - now) / 1000) }
}
