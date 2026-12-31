import type { Workout } from '../types'
import { dayKey, moveToDay } from './dates'
import { parseNumber } from './draft'

export type EditSet = { kg: string; reps: string }

/** A saved workout as the text in the edit form. */
export type WorkoutEdit = {
  name: string
  /** YYYY-MM-DD, like a date field. */
  day: string
  minutes: string
  exercises: { name: string; sets: EditSet[] }[]
}

const EARLIEST_DAY = '2000-01-01'
const MAX_MINUTES = 24 * 60

export const emptyEditSet = (): EditSet => ({ kg: '', reps: '' })

export const minutesLong = (workout: Workout) =>
  Math.max(1, Math.round((workout.end - workout.start) / 60_000))

export const startEdit = (workout: Workout): WorkoutEdit => ({
  name: workout.name,
  day: dayKey(workout.start),
  minutes: String(minutesLong(workout)),
  exercises: workout.exercises.map((e) => ({
    name: e.name,
    sets: e.sets.map((s) => ({ kg: String(s.kg), reps: String(s.reps) })),
  })),
})

const isBlank = (set: EditSet) => !set.kg.trim() && !set.reps.trim()

/** The field that stops this set from being saved. A blank kg means no added weight. */
export function wrongField(set: EditSet): keyof EditSet | null {
  if (isBlank(set)) return null
  if (set.kg.trim() && !/^\d{1,5}([.,]\d*)?$/.test(set.kg.trim())) return 'kg'
  return /^0*[1-9]\d{0,4}$/.test(set.reps.trim()) ? null : 'reps'
}

/** The workout with the edits in it, or a message about what to fix first. Blank sets are left out. */
export function applyEdit(workout: Workout, edit: WorkoutEdit, now: number): Workout | { problem: string } {
  const before = startEdit(workout)

  const isNewDay = edit.day !== before.day
  if (isNewDay && !(edit.day >= EARLIEST_DAY)) return { problem: 'Pick a date' }
  if (isNewDay && edit.day > dayKey(now)) return { problem: 'The date can’t be in the future' }

  const isNewLength = edit.minutes.trim() !== before.minutes
  const minutes = Number(edit.minutes)
  if (isNewLength && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES)) {
    return { problem: `Length must be 1 to ${MAX_MINUTES} minutes` }
  }

  for (const { name, sets } of edit.exercises) {
    for (const [i, set] of sets.entries()) {
      const wrong = wrongField(set)
      if (wrong === 'kg') return { problem: `${name}, set ${i + 1}: kg must be a number` }
      if (wrong) return { problem: `${name}, set ${i + 1}: enter the reps` }
    }
  }
  const exercises = edit.exercises
    .map(({ name, sets }) => ({
      name,
      sets: sets
        .filter((set) => !isBlank(set))
        .map((set) => ({ kg: parseNumber(set.kg), reps: Number(set.reps) })),
    }))
    .filter((e) => e.sets.length > 0)
  if (!exercises.length) return { problem: 'Keep at least one set, or delete the workout instead' }

  const start = isNewDay ? Math.min(moveToDay(workout.start, edit.day), now) : workout.start
  const length = isNewLength ? minutes * 60_000 : workout.end - workout.start
  return { id: workout.id, name: edit.name.trim().slice(0, 60) || 'Workout', start, end: start + length, exercises }
}
