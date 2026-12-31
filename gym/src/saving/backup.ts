import { store, type Page } from '../host'
import type { Backup } from '../lib/backup'
import type { Profile } from '../types'
import { DEFAULT_PROFILE } from './actions'

/** Everything that is saved, except a workout that is still in progress. The gym app on its own can read it too. */
export function readBackup(now: number): Backup {
  const { profile, ...rest } = store().data
  return { savedAt: now, data: { ...rest, profile: profile && { ...DEFAULT_PROFILE, ...profile }, phaseTicks: [] } }
}

/** A backup as the pages that public/js/gym.js keeps. Weight and measurements of one day go together. */
export function toPages({ data }: Backup): Page[] {
  const days = new Map<string, object>()
  for (const { date, ...numbers } of [...data.bodyLogs, ...data.measurements]) {
    days.set(date, { ...days.get(date), ...numbers })
  }
  return [
    ...data.workouts.map(({ id, ...workout }): Page => [pageKey('workout', id), workout]),
    ...[...days].map(([date, numbers]): Page => [`body/${date}`, numbers]),
    ...data.routines.map(({ id, ...routine }): Page => [pageKey('routine', id), routine]),
    ...data.exercises.map((exercise): Page => [pageKey('exercise', exercise.name), exercise]),
    ...(data.profile ? [['profile', withoutNoHeight(data.profile)] as Page] : []),
  ]
}

/** A height of 0 means that none was filled in, so it doesn't replace one. */
const withoutNoHeight = ({ heightCm, ...rest }: Profile) => ({ ...rest, ...(heightCm > 0 && { heightCm }) })

const pageKey = (kind: string, id: string) => store().keyFor(kind, id)

/** Adds a backup to what is here. Nothing is deleted. A workout keeps the sets of both, and for the rest the backup wins. */
export const restoreBackup = async (backup: Backup) => (await store().add(toPages(backup), { wins: true })).saved
