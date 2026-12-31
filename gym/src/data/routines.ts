import type { Routine } from '../types'

export const BUILT_IN_ROUTINES: Routine[] = [
  {
    id: 'push',
    name: 'Push',
    exercises: [
      { name: 'Bench press', sets: 4, reps: 8 },
      { name: 'Overhead press', sets: 3, reps: 8 },
      { name: 'Incline dumbbell press', sets: 3, reps: 10 },
      { name: 'Lateral raise', sets: 3, reps: 15 },
      { name: 'Triceps pushdown', sets: 3, reps: 12 },
    ],
  },
  {
    id: 'pull',
    name: 'Pull',
    exercises: [
      { name: 'Deadlift', sets: 3, reps: 5 },
      { name: 'Pull-up', sets: 3, reps: 8 },
      { name: 'Barbell row', sets: 3, reps: 10 },
      { name: 'Face pull', sets: 3, reps: 15 },
      { name: 'Barbell curl', sets: 3, reps: 10 },
      { name: 'Hammer curl', sets: 2, reps: 12 },
    ],
  },
  {
    id: 'legs',
    name: 'Legs',
    exercises: [
      { name: 'Squat', sets: 4, reps: 6 },
      { name: 'Romanian deadlift', sets: 3, reps: 10 },
      { name: 'Leg press', sets: 3, reps: 12 },
      { name: 'Leg curl', sets: 3, reps: 12 },
      { name: 'Calf raise', sets: 4, reps: 15 },
      { name: 'Hanging leg raise', sets: 3, reps: 12 },
    ],
  },
]
