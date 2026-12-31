import type { Exercise, Muscle } from '../types'

const ex = (name: string, primary: Muscle[], secondary: Muscle[] = []): Exercise => ({
  name,
  primary,
  secondary,
})

export const EXERCISES: Exercise[] = [
  ex('Bench press', ['chest'], ['triceps', 'shoulders']),
  ex('Incline dumbbell press', ['chest', 'shoulders'], ['triceps']),
  ex('Dumbbell fly', ['chest']),
  ex('Cable fly', ['chest']),
  ex('Push-up', ['chest'], ['triceps', 'shoulders']),
  ex('Dips', ['chest', 'triceps'], ['shoulders']),

  ex('Overhead press', ['shoulders'], ['triceps']),
  ex('Dumbbell shoulder press', ['shoulders'], ['triceps']),
  ex('Lateral raise', ['shoulders']),
  ex('Rear delt fly', ['shoulders'], ['back']),
  ex('Face pull', ['shoulders', 'back']),

  ex('Triceps pushdown', ['triceps']),
  ex('Skull crusher', ['triceps']),
  ex('Overhead triceps extension', ['triceps']),

  ex('Deadlift', ['back', 'hamstrings', 'glutes'], ['forearms', 'quads']),
  ex('Pull-up', ['back'], ['biceps', 'forearms']),
  ex('Lat pulldown', ['back'], ['biceps']),
  ex('Barbell row', ['back'], ['biceps', 'forearms']),
  ex('Seated cable row', ['back'], ['biceps']),
  ex('Shrug', ['back'], ['forearms']),

  ex('Barbell curl', ['biceps'], ['forearms']),
  ex('Dumbbell curl', ['biceps'], ['forearms']),
  ex('Hammer curl', ['biceps', 'forearms']),
  ex('Preacher curl', ['biceps']),
  ex('Wrist curl', ['forearms']),

  ex('Squat', ['quads', 'glutes'], ['hamstrings', 'abs']),
  ex('Front squat', ['quads'], ['glutes', 'abs']),
  ex('Leg press', ['quads'], ['glutes']),
  ex('Leg extension', ['quads']),
  ex('Walking lunge', ['quads', 'glutes'], ['hamstrings']),
  ex('Bulgarian split squat', ['quads', 'glutes']),

  ex('Romanian deadlift', ['hamstrings', 'glutes'], ['back']),
  ex('Leg curl', ['hamstrings']),
  ex('Hip thrust', ['glutes'], ['hamstrings']),
  ex('Calf raise', ['calves']),
  ex('Seated calf raise', ['calves']),

  ex('Plank', ['abs']),
  ex('Hanging leg raise', ['abs']),
  ex('Cable crunch', ['abs']),
]
