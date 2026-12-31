import { useEffect, useRef } from 'react'
import { daysAgoLabel, formatDate } from '../../lib/dates'
import { minutesLong } from '../../lib/edit'
import { formatWhole, setsLabel } from '../../lib/format'
import { countSets, volumeKg } from '../../lib/strength'
import type { Workout } from '../../types'
import { useOpenedWorkout } from '../../ui/useTab'

type Props = {
  workouts: Workout[]
  now: number
  /** Left out for sample workouts, which can't be changed. */
  actions?: { onEdit: (workout: Workout) => void; onDelete: (workout: Workout) => void }
}

export function WorkoutList({ workouts, now, actions }: Props) {
  // Coming from Araw's search or a day page, that workout opens.
  const opened = useOpenedWorkout()
  const openedRow = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!openedRow.current) return
    openedRow.current.open = true
    openedRow.current.scrollIntoView({ block: 'center' })
  }, [opened])

  return (
    <section className="card">
      <h2>Workouts</h2>
      {workouts.map((w) => (
        <details key={w.id} ref={w.id === opened ? openedRow : undefined} className="history-workout">
          <summary>
            <span className="history-date">
              {formatDate(w.start)}, {daysAgoLabel(w.start, now)}
            </span>
            <span className="history-name">{w.name}</span>
            <span className="muted small">
              {setsLabel(countSets(w))}, {formatWhole(volumeKg(w))} kg,{' '}
              {minutesLong(w)} min
            </span>
          </summary>
          <div className="history-detail">
            {w.exercises.map((e, i) => (
              <p key={i}>
                <b>{e.name}</b> {e.sets.map((s) => `${s.kg}×${s.reps}`).join(', ')}
              </p>
            ))}
            {actions && (
              <div className="history-actions">
                <button type="button" className="text" onClick={() => actions.onEdit(w)}>
                  Edit workout
                </button>
                <button type="button" className="text danger" onClick={() => actions.onDelete(w)}>
                  Delete
                </button>
              </div>
            )}
          </div>
        </details>
      ))}
    </section>
  )
}
