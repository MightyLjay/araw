import { useEffect, useState } from 'react'
import { now as timeNow } from '../host'

/** The current time, updated every `everyMs` and whenever the app comes back to the screen. */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(timeNow)
  useEffect(() => {
    const update = () => setNow(timeNow())
    const timer = setInterval(update, everyMs)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [everyMs])
  return now
}
