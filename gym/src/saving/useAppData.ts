import { useMemo, useSyncExternalStore } from 'react'
import { getHost, store } from '../host'
import type { BodyLog, Exercise, Measurement, Profile, Routine, Workout } from '../types'
import { DEFAULT_PROFILE } from './actions'

export type AppData = {
  profile: Profile
  routines: Routine[]
  customExercises: Exercise[]
  workouts: Workout[]
  bodyLogs: BodyLog[]
  measurements: Measurement[]
}

/** Everything that is saved, kept up to date. */
export function useAppData(): AppData {
  const saved = useSyncExternalStore(getHost().subscribe, () => store().data)

  return useMemo(() => {
    const { bodyLogs, measurements, workouts, routines, exercises } = saved
    const profile = { ...DEFAULT_PROFILE, ...saved.profile }
    return { profile, routines, customExercises: exercises, workouts, bodyLogs, measurements }
  }, [saved])
}
