import { DAY_MS } from '../../lib/dates'
import { formatWhole, round1 } from '../../lib/format'
import { countSets, volumeKg } from '../../lib/strength'
import type { Workout } from '../../types'

type Props = { workouts: Workout[]; now: number }

export function WeekSummary({ workouts, now }: Props) {
  const week = workouts.filter((w) => now - w.start < 7 * DAY_MS)
  const sets = week.reduce((total, w) => total + countSets(w), 0)
  const volume = week.reduce((total, w) => total + volumeKg(w), 0)

  return (
    <div className="week-summary">
      <Stat value={String(week.length)} label={week.length === 1 ? 'workout' : 'workouts'} />
      <Stat value={String(sets)} label={sets === 1 ? 'set' : 'sets'} />
      <Stat
        value={volume < 10_000 ? formatWhole(volume) : `${round1(volume / 1000)}k`}
        label="kg lifted"
      />
    </div>
  )
}

const Stat = ({ value, label }: { value: string; label: string }) => (
  <div>
    <b className="number">{value}</b>
    <span>{label}</span>
  </div>
)
