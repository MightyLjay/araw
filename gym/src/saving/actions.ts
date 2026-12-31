import { store, toast } from '../host'
import type { BodyLog, Draft, Exercise, Measurement, Profile, Routine, Workout } from '../types'

/** What counts until you choose something. It is never saved. */
export const DEFAULT_PROFILE: Profile = { heightCm: 0, restSeconds: 90, bodyType: 'male', skinTone: 'medium' }

/** Waits for something to be saved and says so when it wasn't, so nothing claims to be saved when it is not. */
async function saved(saving: Promise<boolean>): Promise<boolean> {
  if (await saving) return true
  toast('This browser has no room left, so that isn’t saved. Make some room, then try again.')
  return false
}

export const saveProfile = (chosen: Partial<Profile>) => saved(store().saveProfile(chosen))

/** One weigh-in per day: saving again on the same day replaces it. */
export const saveBodyLog = ({ date, weightKg }: BodyLog) => saved(store().saveBody(date, { weightKg }))

/** Adds to what was measured on the same day, so waist and body fat can be saved apart. */
export const saveMeasurement = ({ date, ...numbers }: Measurement) => saved(store().saveBody(date, numbers))

export const saveWorkout = (workout: Workout) => saved(store().saveWorkout(workout))
export const deleteWorkout = (id: string) => saved(store().deleteWorkout(id))
/** Saves an edited workout, together with what another device changed in it during the edit. */
export const saveEditedWorkout = (before: Workout, edited: Workout) => saved(store().saveEdited(before, edited))

export const saveRoutine = (routine: Routine) => saved(store().saveRoutine(routine))
export const deleteRoutine = (id: string) => saved(store().deleteRoutine(id))

export const saveExercise = (exercise: Exercise) => saved(store().saveExercise(exercise))

export const saveDraft = (draft: Draft | null) => saved(store().saveDraft(draft))
