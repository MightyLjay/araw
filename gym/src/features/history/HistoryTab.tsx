import { useLayoutEffect, useRef, useState } from 'react'
import { deleteWorkout } from '../../saving/actions'
import type { AppData } from '../../saving/useAppData'
import { now as timeNow } from '../../host'
import { addExercise, emptyDraft } from '../../lib/draft'
import { previousSets } from '../../lib/previous'
import type { Draft, Workout } from '../../types'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { goToTab } from '../../ui/useTab'
import { EditWorkout } from './EditWorkout'
import { PersonalBests } from './PersonalBests'
import { RecapCard } from './RecapCard'
import { WeekSummary } from './WeekSummary'
import { WorkoutList } from './WorkoutList'

type Props = {
  data: AppData
  now: number
  /** The workout in progress, if there is one. */
  draft: Draft | null
  onDraftChange: (draft: Draft) => void
}

export function HistoryTab({ data, now, draft, onDraftChange }: Props) {
  const [deleting, setDeleting] = useState<Workout | null>(null)
  const [editing, setEditing] = useState<Workout | null>(null)
  const newestFirst = [...data.workouts].sort((a, b) => b.start - a.start)

  // The edit form opens at its top, and closing it goes back to the same place in the list.
  const listScroll = useRef(0)
  const edit = (workout: Workout) => {
    listScroll.current = window.scrollY
    setEditing(workout)
  }
  const isEditing = editing !== null
  useLayoutEffect(() => {
    window.scrollTo(0, isEditing ? 0 : listScroll.current)
  }, [isEditing])

  const train = (exercises: string[]) => {
    if (exercises.length) {
      const start: Draft = draft ?? { ...emptyDraft(timeNow()), name: 'Catch-up' }
      onDraftChange(
        exercises.reduce(
          (next, name) => addExercise(next, name, previousSets(data.workouts, name)),
          start,
        ),
      )
    }
    goToTab('log')
  }

  if (!newestFirst.length) {
    return (
      <>
        <h2 className="view-title">History</h2>
        <p className="muted">No workouts yet.</p>
        <button type="button" className="solid first-workout" onClick={() => goToTab('log')}>
          {draft ? 'Continue' : 'Log a workout'}
        </button>
      </>
    )
  }
  return (
    <>
      {editing && (
        <EditWorkout
          workout={editing}
          customExercises={data.customExercises}
          onClose={() => setEditing(null)}
        />
      )}
      <div hidden={isEditing}>
        <h2 className="view-title">History</h2>
        <p className="muted small">Last 7 days</p>
        <WeekSummary workouts={newestFirst} now={now} />
        <div className="history-columns">
          <RecapCard data={data} now={now} draft={draft} onTrain={train} />
          <WorkoutList workouts={newestFirst} now={now} onEdit={edit} onDelete={setDeleting} />
          <PersonalBests workouts={newestFirst} />
        </div>
      </div>
      {deleting && (
        <ConfirmDialog
          title="Delete this workout?"
          text="It will be removed from your history and the body heatmap."
          confirmLabel="Delete"
          onConfirm={() => void deleteWorkout(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
