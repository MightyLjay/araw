import { useEffect, useRef, useState } from 'react'
import { saveProfile, saveWorkout } from '../../saving/actions'
import type { AppData } from '../../saving/useAppData'
import { addExercise, finishDraft, removeExercise, updateSets } from '../../lib/draft'
import { formatClock, formatWhole, setsLabel } from '../../lib/format'
import { exerciseLookup } from '../../lib/muscles'
import { previousSets } from '../../lib/previous'
import { countSets, volumeKg } from '../../lib/strength'
import type { Draft } from '../../types'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { now as timeNow, toast } from '../../host'
import { useNow } from '../../ui/useNow'
import { goToTab } from '../../ui/useTab'
import { ExerciseCard } from './ExerciseCard'
import { ExercisePicker } from './ExercisePicker'
import { SaveRoutineForm } from './SaveRoutineForm'

const REST_OPTIONS = [60, 90, 120, 150, 180, 240]

type OpenSheet = 'picker' | 'save-routine' | 'cancel' | 'nothing-ticked' | null

type Props = {
  data: AppData
  draft: Draft
  /** True after tapping "Empty workout", to go straight to picking the first exercise. */
  pickFirst: boolean
  onDraftChange: (draft: Draft) => void
  /** The workout is over, either saved or thrown away. */
  onEnd: () => void
  onSetDone: () => void
}

export function ActiveWorkout({ data, draft, pickFirst, onDraftChange, onEnd, onSetDone }: Props) {
  const [sheet, setSheet] = useState<OpenSheet>(pickFirst && !draft.exercises.length ? 'picker' : null)
  const closeSheet = () => setSheet(null)

  const cards = useRef<HTMLDivElement>(null)
  const scrollToNew = useRef(false)
  useEffect(() => {
    if (!scrollToNew.current) return
    scrollToNew.current = false
    cards.current?.lastElementChild?.scrollIntoView({ block: 'center' })
  }, [draft.exercises.length])

  const lookup = exerciseLookup(data.customExercises)
  const allSets = draft.exercises.flatMap((e) => e.sets)

  const pickExercise = (name: string) => {
    scrollToNew.current = true
    onDraftChange(addExercise(draft, name, previousSets(data.savedWorkouts, name)))
    closeSheet()
  }

  const finish = async () => {
    // The start time as the id means a double tap on Finish can't save it twice.
    const workout = finishDraft(draft, `workout-${draft.start}`, timeNow())
    if (!workout) return setSheet('nothing-ticked')
    if (!(await saveWorkout(workout))) return
    onEnd()
    toast(`Saved: ${setsLabel(countSets(workout))}, ${formatWhole(volumeKg(workout))} kg lifted`)
    goToTab('body')
  }

  return (
    <div className="workout-log">
      <h2 className="sr">The workout that is going on</h2>
      <div className="workout-header">
        <input
          type="text"
          className="workout-name"
          aria-label="Workout name"
          maxLength={60}
          value={draft.name}
          onChange={(event) => onDraftChange({ ...draft, name: event.target.value })}
        />
        <ElapsedTime since={draft.start} />
        <button type="button" className="solid" onClick={finish}>
          Finish
        </button>
      </div>

      <div className="workout-meta">
        <label>
          Rest timer
          <select
            value={data.profile.restSeconds}
            onChange={(event) => void saveProfile({ restSeconds: Number(event.target.value) })}
          >
            {REST_OPTIONS.map((seconds) => (
              <option key={seconds} value={seconds}>
                {formatClock(seconds)}
              </option>
            ))}
          </select>
        </label>
        <span>
          {allSets.filter((s) => s.done).length} of {allSets.length} sets done
        </span>
      </div>

      <div ref={cards}>
        {draft.exercises.map((e, i) => (
          <ExerciseCard
            key={i}
            exercise={lookup(e.name)}
            sets={e.sets}
            previous={previousSets(data.savedWorkouts, e.name)}
            onSetsChange={(sets) => onDraftChange(updateSets(draft, i, () => sets))}
            onSetDone={onSetDone}
            onRemove={() => onDraftChange(removeExercise(draft, i))}
          />
        ))}
      </div>

      <button type="button" className="outline wide" onClick={() => setSheet('picker')}>
        + Add exercise
      </button>
      <div className="workout-footer">
        <button
          type="button"
          className="text"
          onClick={() =>
            draft.exercises.length ? setSheet('save-routine') : toast('Add an exercise first')
          }
        >
          Save as routine
        </button>
        <button type="button" className="text danger" onClick={() => setSheet('cancel')}>
          Cancel workout
        </button>
      </div>

      {sheet === 'picker' && (
        <ExercisePicker
          customExercises={data.customExercises}
          onPick={pickExercise}
          onClose={closeSheet}
        />
      )}
      {sheet === 'save-routine' && <SaveRoutineForm draft={draft} onClose={closeSheet} />}
      {sheet === 'cancel' && (
        <ConfirmDialog
          title="Cancel this workout?"
          text="Nothing from this session will be saved."
          confirmLabel="Discard workout"
          cancelLabel="Keep going"
          onConfirm={onEnd}
          onClose={closeSheet}
        />
      )}
      {sheet === 'nothing-ticked' && (
        <ConfirmDialog
          title="No sets ticked yet"
          text="Tap the tick on each set as you finish it, then tap Finish."
          confirmLabel="Discard workout"
          cancelLabel="Keep going"
          onConfirm={onEnd}
          onClose={closeSheet}
        />
      )}
    </div>
  )
}

function ElapsedTime({ since }: { since: number }) {
  const now = useNow(1000)
  return <span className="number workout-time">{formatClock((now - since) / 1000)}</span>
}
