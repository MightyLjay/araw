import { addSet } from '../../lib/draft'
import { muscleLabel } from '../../lib/muscles'
import { previousSet, suggestSet, toggleSet } from '../../lib/previous'
import type { DraftSet, Exercise, WorkoutSet } from '../../types'
import { SetRow } from './SetRow'

type Props = {
  exercise: Exercise
  sets: DraftSet[]
  /** This exercise's sets from the last workout that had it. */
  previous: WorkoutSet[]
  onSetsChange: (sets: DraftSet[]) => void
  onSetDone: () => void
  onRemove: () => void
}

export function ExerciseCard({ exercise, sets, previous, onSetsChange, onSetDone, onRemove }: Props) {
  const edit = (index: number, changes: Partial<DraftSet>) =>
    onSetsChange(sets.map((set, i) => (i === index ? { ...set, ...changes } : set)))

  const toggle = (index: number) => {
    const next = toggleSet(previous, sets, index)
    onSetsChange(next)
    if (next[index]?.done) onSetDone()
  }

  return (
    <section className="exercise-card" aria-label={exercise.name}>
      <header>
        <div>
          <h3>{exercise.name}</h3>
          <small>{muscleLabel(exercise)}</small>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={`Remove ${exercise.name}`}
          onClick={onRemove}
        >
          ×
        </button>
      </header>

      <div className="set-row set-heading" aria-hidden="true">
        <span>Set</span>
        <span>Previous</span>
        <span>kg</span>
        <span>Reps</span>
      </div>
      {sets.map((set, i) => (
        <SetRow
          key={i}
          number={i + 1}
          set={set}
          previous={previousSet(previous, i)}
          suggestion={suggestSet(previous, sets, i)}
          onEdit={(changes) => edit(i, changes)}
          onToggle={() => toggle(i)}
        />
      ))}

      <div className="exercise-actions">
        <button type="button" className="text" onClick={() => onSetsChange(addSet(sets))}>
          + Add set
        </button>
        {sets.length > 1 && (
          <button
            type="button"
            className="text"
            onClick={() => onSetsChange(sets.slice(0, -1))}
          >
            Remove last set
          </button>
        )}
      </div>
    </section>
  )
}
