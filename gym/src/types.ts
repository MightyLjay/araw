export type Muscle =
  | 'chest'
  | 'shoulders'
  | 'back'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'calves'

/** One number per muscle: sets this week, growth from 0 to 1, and so on. */
export type PerMuscle = Record<Muscle, number>

/** Which of the two 3D bodies to show. */
export type BodyType = 'male' | 'female'
export type SkinTone = 'light' | 'medium' | 'dark'

/** heightCm is 0 until the user enters it. */
export type Profile = { heightCm: number; restSeconds: number; bodyType: BodyType; skinTone: SkinTone }

/** date is a local calendar day, YYYY-MM-DD, so there is one weigh-in per day. */
export type BodyLog = { date: string; weightKg: number }

/** Waist and body fat on a day, like BodyLog. Each has at least one of the two. */
export type Measurement = { date: string; waistCm?: number; bodyFatPct?: number }

export type Exercise = { name: string; primary: Muscle[]; secondary: Muscle[] }

export type Routine = {
  id: string
  name: string
  exercises: { name: string; sets: number; reps: number }[]
}

export type WorkoutSet = { kg: number; reps: number }

export type Workout = {
  id: string
  name: string
  /** Milliseconds since 1970, like Date.now(). */
  start: number
  end: number
  exercises: { name: string; sets: WorkoutSet[] }[]
}

/** kg and reps stay as typed text until the workout is finished. */
export type DraftSet = { kg: string; reps: string; done: boolean; targetReps: number }

/** The workout being logged right now. */
export type Draft = {
  name: string
  start: number
  exercises: { name: string; sets: DraftSet[] }[]
}
