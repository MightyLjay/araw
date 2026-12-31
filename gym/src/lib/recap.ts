import { BUILT_IN_ROUTINES } from '../data/routines'
import type { Exercise, Muscle, Workout } from '../types'
import { MUSCLES, weeklySets, type ExerciseLookup } from './muscles'

/**
 * Fewer sets than this in 7 days counts as under-trained. It is the lowest group in a review of
 * weekly sets and muscle growth (Schoenfeld and others, 2017).
 */
export const ENOUGH_SETS = 5
/** As many exercises as the longest built-in routine. */
const MAX_EXERCISES = 6

export type MuscleWeek = {
  muscle: Muscle
  /** Sets in the last 7 days. */
  sets: number
  /** When it was last trained, or null if never. */
  lastTrained: number | null
}

export type WeeklyRecap = {
  /** Most in need first: the fewest sets, then the longest wait. */
  underTrained: MuscleWeek[]
  /** Most sets first. */
  covered: MuscleWeek[]
}

export function weeklyRecap(workouts: Workout[], lookup: ExerciseLookup, now: number): WeeklyRecap {
  const sets = weeklySets(workouts, lookup, now)
  const lastTrained = new Map<Muscle, number>()
  for (const { start, exercises } of workouts) {
    for (const { name, sets } of exercises) {
      if (!sets.length) continue
      const { primary, secondary } = lookup(name)
      for (const m of [...primary, ...secondary]) {
        lastTrained.set(m, Math.max(start, lastTrained.get(m) ?? 0))
      }
    }
  }
  const weeks = MUSCLES.map((muscle) => ({
    muscle,
    sets: sets[muscle],
    lastTrained: lastTrained.get(muscle) ?? null,
  }))
  return {
    underTrained: weeks
      .filter((week) => week.sets < ENOUGH_SETS)
      .sort((a, b) => a.sets - b.sets || (a.lastTrained ?? 0) - (b.lastTrained ?? 0)),
    covered: weeks.filter((week) => week.sets >= ENOUGH_SETS).sort((a, b) => b.sets - a.sets),
  }
}

const inRoutines = new Set(BUILT_IN_ROUTINES.flatMap((r) => r.exercises.map((e) => e.name)))

/**
 * An exercise for each muscle, in the same order, until the workout is long enough. Muscles can
 * share one. It prefers what the user did last for a muscle, then what trains the most of the rest.
 */
export function suggestExercises(
  muscles: Muscle[],
  exercises: Exercise[],
  workouts: Workout[],
): Map<Muscle, string> {
  const byName = new Map(exercises.map((e) => [e.name, e]))
  const doneNewestFirst = [...workouts]
    .sort((a, b) => b.start - a.start)
    .flatMap((w) => w.exercises.flatMap((e) => byName.get(e.name) ?? []))

  const picked = new Map<Muscle, string>()
  const names = new Set<string>()
  for (const muscle of muscles) {
    if (picked.has(muscle) || names.size === MAX_EXERCISES) continue
    const isNeeded = (m: Muscle) => muscles.includes(m) && !picked.has(m)
    const needed = (e: Exercise) => e.primary.filter(isNeeded).length
    const extra = (e: Exercise) => e.primary.length - needed(e)
    const known = (e: Exercise) => (inRoutines.has(e.name) ? 1 : 0)
    const trainsIt = (e: Exercise) => e.primary.includes(muscle)
    const best =
      doneNewestFirst.find(trainsIt) ??
      exercises
        .filter(trainsIt)
        .sort((a, b) => needed(b) - needed(a) || extra(a) - extra(b) || known(b) - known(a))[0]
    if (!best) continue
    names.add(best.name)
    for (const m of best.primary.filter(isNeeded)) picked.set(m, best.name)
  }
  return picked
}
