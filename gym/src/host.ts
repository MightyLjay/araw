import type { BodyLog, Draft, Exercise, Measurement, Profile, Routine, Workout } from './types'

/** Everything that is saved. The same object until something changes. */
export type GymData = {
  /** Only what was chosen so far. */
  profile: Partial<Profile> | null
  bodyLogs: BodyLog[]
  measurements: Measurement[]
  workouts: Workout[]
  routines: Routine[]
  exercises: Exercise[]
}
export type Page = [key: string, value: unknown]

/** Where the gym is kept: public/js/gym.js. Everything that saves resolves to whether it worked. */
export type GymStore = {
  readonly data: GymData
  readonly draft: Draft | null
  /** False when this browser keeps nothing, and it is all gone once the page closes. */
  readonly lasts: boolean
  saveProfile(chosen: Partial<Profile>): Promise<boolean>
  saveBody(date: string, numbers: { weightKg?: number; waistCm?: number; bodyFatPct?: number }): Promise<boolean>
  saveWorkout(workout: Workout): Promise<boolean>
  saveEdited(before: Workout, edited: Workout): Promise<boolean>
  deleteWorkout(id: string): Promise<boolean>
  saveRoutine(routine: Routine): Promise<boolean>
  deleteRoutine(id: string): Promise<boolean>
  saveExercise(exercise: Exercise): Promise<boolean>
  saveDraft(draft: Draft | null): Promise<boolean>
  /** Where something is kept, from its id, or the name of an exercise. */
  keyFor(kind: string, id: string): string
  add(pages: Page[], how: { wins: boolean }): Promise<{ saved: boolean }>
}

/** What the page around it (public/js/gympage.js) gives the gym. */
export type Host = {
  store: GymStore
  /** Calls the listener after every change, also one from another tab or device. */
  subscribe: (listener: () => void) => () => void
  /** Made-up workouts to show until there are some, or null in the demo, where everything is made up. */
  example: GymData | null
  /** The time. In the demo it is always Tuesday morning when the page opens. */
  now: () => number
  toast: (message: string) => void
  /** "Saved online", "Only in this browser" */
  where: () => string
  /** Places in the page's header for the tabs and the backup button. */
  places: { tabs: Element; actions: Element }
}

let host: Host

export const setHost = (given: Host) => {
  host = given
}
export const getHost = () => host
export const store = () => host.store
export const now = () => host.now()
export const toast = (message: string) => host.toast(message)
