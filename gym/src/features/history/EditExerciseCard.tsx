import { emptyEditSet, wrongField, type EditSet } from '../../lib/edit'
import { muscleLabel } from '../../lib/muscles'
import type { Exercise } from '../../types'

type Props = {
  exercise: Exercise
  sets: EditSet[]
  /** Marks the fields that need fixing, once the user has tried to save. */
  showProblems: boolean
  onSetsChange: (sets: EditSet[]) => void
  onRemove: () => void
}

export function EditExerciseCard({ exercise, sets, showProblems, onSetsChange, onRemove }: Props) {
  const edit = (index: number, changes: Partial<EditSet>) =>
    onSetsChange(sets.map((set, i) => (i === index ? { ...set, ...changes } : set)))

  return (
    <section className="exercise-card" aria-label={exercise.name}>
      <header>
        <div>
          <h3>{exercise.name}</h3>
          <small>{muscleLabel(exercise)}</small>
        </div>
        <button type="button" className="text danger" onClick={onRemove}>
          Remove<span className="sr"> {exercise.name}</span>
        </button>
      </header>

      {sets.length > 0 && (
        <div className="set-row edit set-heading" aria-hidden="true">
          <span>Set</span>
          <span>kg</span>
          <span>Reps</span>
        </div>
      )}
      {sets.map((set, i) => {
        const wrong = showProblems ? wrongField(set) : null
        return (
          <div key={i} className="set-row edit">
            <span className="set-number">{i + 1}</span>
            <input
              type="text"
              inputMode="decimal"
              value={set.kg}
              placeholder="0"
              aria-label={`Set ${i + 1} weight in kg`}
              aria-invalid={wrong === 'kg'}
              onChange={(event) => edit(i, { kg: event.target.value })}
            />
            <input
              type="text"
              inputMode="numeric"
              value={set.reps}
              aria-label={`Set ${i + 1} reps`}
              aria-invalid={wrong === 'reps'}
              onChange={(event) => edit(i, { reps: event.target.value })}
            />
            <button
              type="button"
              className="icon-button"
              aria-label={`Remove set ${i + 1}`}
              onClick={() => onSetsChange(sets.filter((_, other) => other !== i))}
            >
              ×
            </button>
          </div>
        )
      })}

      <div className="exercise-actions">
        <button
          type="button"
          className="text"
          onClick={() => onSetsChange([...sets, { ...(sets.at(-1) ?? emptyEditSet()) }])}
        >
          + Add set
        </button>
      </div>
    </section>
  )
}
