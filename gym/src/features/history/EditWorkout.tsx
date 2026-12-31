import { useEffect, useRef, useState, type FormEvent } from 'react'
import { saveEditedWorkout } from '../../saving/actions'
import { dayKey } from '../../lib/dates'
import { applyEdit, emptyEditSet, startEdit, type EditSet, type WorkoutEdit } from '../../lib/edit'
import { exerciseLookup } from '../../lib/muscles'
import type { Exercise, Workout } from '../../types'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { now as timeNow, toast } from '../../host'
import { ExercisePicker } from '../workout/ExercisePicker'
import { EditExerciseCard } from './EditExerciseCard'

type Props = { workout: Workout; customExercises: Exercise[]; onClose: () => void }

export function EditWorkout({ workout, customExercises, onClose }: Props) {
  const [edit, setEdit] = useState<WorkoutEdit>(() => startEdit(workout))
  const [sheet, setSheet] = useState<'picker' | 'discard' | null>(null)
  const [showProblems, setShowProblems] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const lookup = exerciseLookup(customExercises)

  const change = (changes: Partial<WorkoutEdit>) => setEdit({ ...edit, ...changes })
  const changeSets = (index: number, sets: EditSet[]) =>
    change({ exercises: edit.exercises.map((e, i) => (i === index ? { ...e, sets } : e)) })

  const scrollToNew = useRef(false)
  useEffect(() => {
    if (!scrollToNew.current) return
    scrollToNew.current = false
    const cards = form.current?.querySelectorAll('.exercise-card')
    cards?.[cards.length - 1]?.scrollIntoView({ block: 'center' })
  }, [edit.exercises.length])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const result = applyEdit(workout, edit, timeNow())
    if ('problem' in result) {
      setShowProblems(true)
      toast(result.problem)
      // After the fields are marked.
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      )
      return
    }
    if (!(await saveEditedWorkout(workout, result))) return
    onClose()
    toast('Workout updated')
  }

  const cancel = () => {
    const isChanged = JSON.stringify(edit) !== JSON.stringify(startEdit(workout))
    if (isChanged) setSheet('discard')
    else onClose()
  }

  return (
    <>
      <form ref={form} className="edit-workout" noValidate onSubmit={save}>
        <div className="workout-header">
          <h2>Edit workout</h2>
          <button type="button" className="text" onClick={cancel}>
            Cancel
          </button>
          <button className="solid">Save</button>
        </div>

        <div className="card edit-workout-fields">
          <label>
            Name
            <input
              type="text"
              maxLength={60}
              value={edit.name}
              onChange={(event) => change({ name: event.target.value })}
            />
          </label>
          <label>
            Date
            <input
              type="date"
              max={dayKey(timeNow())}
              value={edit.day}
              onChange={(event) => change({ day: event.target.value })}
            />
          </label>
          <label>
            Minutes
            <input
              type="text"
              inputMode="numeric"
              value={edit.minutes}
              onChange={(event) => change({ minutes: event.target.value })}
            />
          </label>
        </div>

        {edit.exercises.map((e, i) => (
          <EditExerciseCard
            key={i}
            exercise={lookup(e.name)}
            sets={e.sets}
            showProblems={showProblems}
            onSetsChange={(sets) => changeSets(i, sets)}
            onRemove={() => change({ exercises: edit.exercises.filter((_, other) => other !== i) })}
          />
        ))}
        <button type="button" className="outline wide" onClick={() => setSheet('picker')}>
          + Add exercise
        </button>
      </form>

      {/* Outside the form, because the picker has a form of its own. */}
      {sheet === 'picker' && (
        <ExercisePicker
          customExercises={customExercises}
          onPick={(name) => {
            scrollToNew.current = true
            change({ exercises: [...edit.exercises, { name, sets: [emptyEditSet()] }] })
            setSheet(null)
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'discard' && (
        <ConfirmDialog
          title="Discard your changes?"
          text="The workout stays as it was."
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          onConfirm={onClose}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  )
}
