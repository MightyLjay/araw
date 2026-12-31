import { EXERCISES } from '../data/exercises'
import type { Exercise, Muscle, PerMuscle, Workout } from '../types'
import { DAY_MS } from './dates'

export const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  back: 'Back',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  abs: 'Abs',
  glutes: 'Glutes',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  calves: 'Calves',
}

export const MUSCLES = Object.keys(MUSCLE_NAMES) as Muscle[]

/** Muscles you only see with the body turned around. */
export const BACK_SIDE: ReadonlySet<Muscle> = new Set<Muscle>([
  'back',
  'triceps',
  'glutes',
  'hamstrings',
  'calves',
])

const PRIMARY_FACTOR = 1
const SECONDARY_FACTOR = 0.5

export type ExerciseLookup = (name: string) => Exercise

/** Finds an exercise by name. An unknown name trains no muscles. */
export function exerciseLookup(custom: Exercise[]): ExerciseLookup {
  const byName = new Map([...custom, ...EXERCISES].map((e) => [e.name, e]))
  return (name) => byName.get(name) ?? { name, primary: [], secondary: [] }
}

const forEachMuscle = (value: (m: Muscle) => number) =>
  Object.fromEntries(MUSCLES.map((m) => [m, value(m)])) as PerMuscle

/** Adds up sets per muscle, with each workout weighted by how many days ago it was. */
function sumSets(
  workouts: Workout[],
  lookup: ExerciseLookup,
  now: number,
  weight: (daysAgo: number) => number,
): PerMuscle {
  const total = forEachMuscle(() => 0)
  for (const workout of workouts) {
    const w = weight(Math.max(0, (now - workout.start) / DAY_MS))
    for (const { name, sets } of workout.exercises) {
      const { primary, secondary } = lookup(name)
      for (const m of primary) total[m] += sets.length * PRIMARY_FACTOR * w
      for (const m of secondary) total[m] += sets.length * SECONDARY_FACTOR * w
    }
  }
  return total
}

/** Sets per muscle in the last 7 days. A secondary muscle counts half a set. */
export const weeklySets = (workouts: Workout[], lookup: ExerciseLookup, now: number) =>
  sumSets(workouts, lookup, now, (daysAgo) => (daysAgo < 7 ? 1 : 0))

/** Growth per muscle from 0 to 1. Old training fades; more and more sets are needed near 1. */
export function growth(workouts: Workout[], lookup: ExerciseLookup, now: number): PerMuscle {
  const score = sumSets(workouts, lookup, now, (daysAgo) => Math.exp(-daysAgo / 90))
  return forEachMuscle((m) => 1 - Math.exp(-score[m] / 120))
}

/** "Chest, also triceps, shoulders" */
export function muscleLabel({ primary, secondary }: Exercise): string {
  const main = primary.map((m) => MUSCLE_NAMES[m]).join(', ')
  if (!secondary.length) return main
  return `${main}, also ${secondary.map((m) => MUSCLE_NAMES[m].toLowerCase()).join(', ')}`
}
