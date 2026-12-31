import { useState } from 'react'
import { BUILT_IN_ROUTINES } from '../../data/routines'
import { deleteRoutine } from '../../saving/actions'
import { daysAgoLabel } from '../../lib/dates'
import type { Routine, Workout } from '../../types'
import { ConfirmDialog } from '../../ui/ConfirmDialog'

type Props = {
  customRoutines: Routine[]
  savedWorkouts: Workout[]
  now: number
  onStart: (routine: Routine) => void
  onStartEmpty: () => void
}

export function RoutineGrid({ customRoutines, savedWorkouts, now, onStart, onStartEmpty }: Props) {
  const [deleting, setDeleting] = useState<Routine | null>(null)

  const summary = (routine: Routine) => {
    const starts = savedWorkouts.filter((w) => w.name === routine.name).map((w) => w.start)
    const count = routine.exercises.length
    const label = `${count} ${count === 1 ? 'exercise' : 'exercises'}`
    return starts.length ? `${label}, last ${daysAgoLabel(Math.max(...starts), now)}` : label
  }

  const card = (routine: Routine, isCustom: boolean) => (
    <div key={routine.id} className="routine-card">
      <button type="button" className="routine-start" onClick={() => onStart(routine)}>
        <span className="routine-name">{routine.name}</span>
        <span className="routine-exercises">{routine.exercises.map((e) => e.name).join(', ')}</span>
        <span className="routine-summary">{summary(routine)}</span>
      </button>
      {isCustom && (
        <button
          type="button"
          className="text danger routine-delete"
          aria-label={`Delete ${routine.name} routine`}
          onClick={() => setDeleting(routine)}
        >
          Delete
        </button>
      )}
    </div>
  )

  return (
    <>
      <h2 className="view-title">Start a workout</h2>
      <p className="muted">Pick a routine. Your last weights and reps fill in for you.</p>
      <div className="routine-grid">
        {BUILT_IN_ROUTINES.map((r) => card(r, false))}
        {customRoutines.map((r) => card(r, true))}
        <div className="routine-card">
          <button type="button" className="routine-start empty" onClick={onStartEmpty}>
            <span className="routine-name">Empty workout</span>
            <span className="routine-exercises">Add exercises as you go</span>
          </button>
        </div>
      </div>
      {deleting && (
        <ConfirmDialog
          title="Delete routine?"
          text={`“${deleting.name}” will be removed. Past workouts stay.`}
          confirmLabel="Delete"
          onConfirm={() => void deleteRoutine(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
