import type { Workout, WorkoutSet } from '../types'

/** Estimated one-rep max, Epley formula. */
export const oneRepMax = ({ kg, reps }: WorkoutSet) => kg * (1 + reps / 30)

export type PersonalBest = { name: string; set: WorkoutSet; oneRepMax: number }

/** Best estimated one-rep max per exercise, strongest first. Bodyweight sets (0 kg) are skipped. */
export function personalBests(workouts: Workout[]): PersonalBest[] {
  const best = new Map<string, PersonalBest>()
  for (const workout of workouts) {
    for (const { name, sets } of workout.exercises) {
      for (const set of sets) {
        if (!(set.kg > 0 && set.reps > 0)) continue
        const value = oneRepMax(set)
        if (value > (best.get(name)?.oneRepMax ?? 0)) best.set(name, { name, set, oneRepMax: value })
      }
    }
  }
  return [...best.values()].sort((a, b) => b.oneRepMax - a.oneRepMax)
}

export const countSets = (workout: Workout) =>
  workout.exercises.reduce((total, e) => total + e.sets.length, 0)

/** Total kg lifted: weight × reps over every set. */
export const volumeKg = (workout: Workout) =>
  workout.exercises.reduce((total, e) => total + e.sets.reduce((t, s) => t + s.kg * s.reps, 0), 0)
