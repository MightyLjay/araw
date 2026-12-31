import type { Workout, WorkoutSet } from '../types'

/** Short way to write a workout in a test: workout(start, { Squat: [[80, 6], [80, 5]] }) */
export function workout(start: number, exercises: Record<string, [kg: number, reps: number][]>): Workout {
  return {
    id: String(start),
    name: 'Test',
    start,
    end: start + 3_600_000,
    exercises: Object.entries(exercises).map(([name, sets]) => ({
      name,
      sets: sets.map(([kg, reps]): WorkoutSet => ({ kg, reps })),
    })),
  }
}
