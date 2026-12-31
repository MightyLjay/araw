import { onlyNumber } from '../../lib/draft'
import type { DraftSet, WorkoutSet } from '../../types'
import { CheckIcon } from '../../ui/icons'

type Props = {
  number: number
  set: DraftSet
  previous: WorkoutSet | undefined
  suggestion: { kg: string; reps: string }
  onEdit: (changes: Partial<DraftSet>) => void
  onToggle: () => void
}

export function SetRow({ number, set, previous, suggestion, onEdit, onToggle }: Props) {
  return (
    <div className={set.done ? 'set-row done' : 'set-row'}>
      <span className="set-number">{number}</span>
      <span className="set-previous">{previous ? `${previous.kg} × ${previous.reps}` : '–'}</span>
      <input
        type="text"
        inputMode="decimal"
        value={set.kg}
        placeholder={suggestion.kg}
        aria-label={`Set ${number} weight in kg`}
        onChange={(event) => onEdit({ kg: onlyNumber(event.target.value) })}
      />
      <input
        type="text"
        inputMode="numeric"
        value={set.reps}
        placeholder={suggestion.reps}
        aria-label={`Set ${number} reps`}
        onChange={(event) => onEdit({ reps: onlyNumber(event.target.value) })}
      />
      <button
        type="button"
        className="set-tick"
        aria-label={`Set ${number} done`}
        aria-pressed={set.done}
        onClick={onToggle}
      >
        <CheckIcon size={20} />
      </button>
    </div>
  )
}
