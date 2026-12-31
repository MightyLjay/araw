import type { Draft, DraftSet, Routine, Workout, WorkoutSet } from '../types'

const emptySet = (targetReps: number): DraftSet => ({ kg: '', reps: '', done: false, targetReps })

export const emptyDraft = (now: number): Draft => ({ name: 'Workout', start: now, exercises: [] })

export const draftFromRoutine = (routine: Routine, now: number): Draft => ({
  name: routine.name,
  start: now,
  exercises: routine.exercises.map((e) => ({
    name: e.name,
    sets: Array.from({ length: e.sets }, () => emptySet(e.reps)),
  })),
})

/** Adds an exercise with as many sets as last time, kept between 3 and 5. */
export function addExercise(draft: Draft, name: string, previous: WorkoutSet[]): Draft {
  const count = Math.max(3, Math.min(5, previous.length || 3))
  const targetReps = previous[0]?.reps ?? 10
  const sets = Array.from({ length: count }, () => emptySet(targetReps))
  return { ...draft, exercises: [...draft.exercises, { name, sets }] }
}

export const removeExercise = (draft: Draft, index: number): Draft => ({
  ...draft,
  exercises: draft.exercises.filter((_, i) => i !== index),
})

export const updateSets = (
  draft: Draft,
  exerciseIndex: number,
  update: (sets: DraftSet[]) => DraftSet[],
): Draft => ({
  ...draft,
  exercises: draft.exercises.map((e, i) =>
    i === exerciseIndex ? { ...e, sets: update(e.sets) } : e,
  ),
})

/** A new set starts with the numbers typed in the last one. */
export function addSet(sets: DraftSet[]): DraftSet[] {
  const last = sets.at(-1)
  return [...sets, last ? { ...last, done: false } : emptySet(10)]
}

/** Typed text to a number. iPhone keypads in many regions type "62,5", so a comma is a decimal point. */
export function parseNumber(text: string): number {
  const number = Number.parseFloat(text.trim().replace(',', '.'))
  return number > 0 && number < 100_000 ? number : 0
}

/** What can be typed as kg or reps: digits, and a point or comma. */
export const onlyNumber = (text: string) => text.replace(/[^\d.,]/g, '').slice(0, 7)

/** The finished workout, with only ticked sets that have reps. Null when there are none. */
export function finishDraft(draft: Draft, id: string, now: number): Workout | null {
  const exercises = draft.exercises
    .map((e) => ({
      name: e.name,
      sets: e.sets
        .filter((s) => s.done)
        .map((s) => ({ kg: parseNumber(s.kg), reps: Math.trunc(parseNumber(s.reps)) }))
        .filter((s) => s.reps > 0),
    }))
    .filter((e) => e.sets.length > 0)
  if (!exercises.length) return null
  return {
    id,
    name: draft.name.trim().slice(0, 60) || 'Workout',
    start: draft.start,
    // Never before it began, also when the clock of this device was set back.
    end: Math.max(now, draft.start),
    exercises,
  }
}

export const draftToRoutine = (draft: Draft, id: string, name: string): Routine => ({
  id,
  name: name.trim() || 'My routine',
  exercises: draft.exercises.map((e) => ({
    name: e.name,
    sets: e.sets.length,
    reps: Math.trunc(parseNumber(e.sets[0]?.reps ?? '')) || e.sets[0]?.targetReps || 10,
  })),
})
