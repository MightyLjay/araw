import type { DraftSet, Workout, WorkoutSet } from '../types'

/** The sets from the most recent workout that contains this exercise. */
export function previousSets(workouts: Workout[], exerciseName: string): WorkoutSet[] {
  let latestStart = -Infinity
  let sets: WorkoutSet[] = []
  for (const workout of workouts) {
    const match = workout.exercises.find((e) => e.name === exerciseName)
    if (match && workout.start > latestStart) {
      latestStart = workout.start
      sets = match.sets
    }
  }
  return sets
}

/** Last time's set with this number. Extra sets compare with last time's final set. */
export const previousSet = (previous: WorkoutSet[], index: number): WorkoutSet | undefined =>
  previous[index] ?? previous.at(-1)

const isFilled = (text: string) => text.trim() !== ''

/** What an empty kg or reps field suggests: last time's number, else the nearest set above. */
export function suggestSet(
  previous: WorkoutSet[],
  sets: DraftSet[],
  index: number,
): { kg: string; reps: string } {
  const last = previousSet(previous, index)
  if (last) return { kg: String(last.kg), reps: String(last.reps) }
  const above = sets.slice(0, index)
  return {
    kg: above.findLast((s) => isFilled(s.kg))?.kg.trim() ?? '0',
    reps:
      above.findLast((s) => isFilled(s.reps))?.reps.trim() ?? String(sets[index]?.targetReps || 10),
  }
}

/** Ticks or unticks a set. Ticking fills empty fields from the suggestion. */
export function toggleSet(previous: WorkoutSet[], sets: DraftSet[], index: number): DraftSet[] {
  const suggestion = suggestSet(previous, sets, index)
  return sets.map((set, i) => {
    if (i !== index) return set
    if (set.done) return { ...set, done: false }
    return {
      ...set,
      done: true,
      kg: isFilled(set.kg) ? set.kg : suggestion.kg,
      reps: isFilled(set.reps) ? set.reps : suggestion.reps,
    }
  })
}
