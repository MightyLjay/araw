import { useMemo, useSyncExternalStore } from 'react'
import { getHost, store } from '../host'
import type { BodyLog, Exercise, Measurement, Profile, Routine, Workout } from '../types'
import { DEFAULT_PROFILE } from './actions'

export type AppData = {
  profile: Profile
  routines: Routine[]
  customExercises: Exercise[]
  /** Only what the user logged. Use this for anything that feeds a new workout. */
  savedWorkouts: Workout[]
  /** What to show: the user's own data, or an example until there is some. */
  shown: { workouts: Workout[]; bodyLogs: BodyLog[]; measurements: Measurement[]; heightCm: number }
  isSample: { workouts: boolean; bodyLogs: boolean; measurements: boolean; height: boolean }
}

/** Everything that is saved, kept up to date. */
export function useAppData(): AppData {
  const { subscribe, example } = getHost()
  const saved = useSyncExternalStore(subscribe, () => store().data)

  return useMemo(() => {
    const { bodyLogs, measurements, workouts, routines, exercises } = saved
    const profile = { ...DEFAULT_PROFILE, ...saved.profile }
    const isSample = {
      workouts: example !== null && workouts.length === 0,
      bodyLogs: example !== null && bodyLogs.length === 0,
      // An example waist next to the user's own weight would shape their body wrongly.
      measurements: example !== null && measurements.length === 0 && bodyLogs.length === 0,
      height: example !== null && profile.heightCm === 0,
    }
    return {
      profile,
      routines,
      customExercises: exercises,
      savedWorkouts: workouts,
      shown: {
        workouts: example && isSample.workouts ? example.workouts : workouts,
        bodyLogs: example && isSample.bodyLogs ? example.bodyLogs : bodyLogs,
        measurements: example && isSample.measurements ? example.measurements : measurements,
        heightCm: (example && isSample.height ? example.profile?.heightCm : profile.heightCm) || DEFAULT_HEIGHT_CM,
      },
      isSample,
    }
  }, [saved, example])
}

const DEFAULT_HEIGHT_CM = 172
