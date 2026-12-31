import { store, type Page } from '../host'
import type { Backup } from '../lib/backup'

/** Everything that is saved, except a workout that is still in progress. The gym app on its own can read it too. */
export const readBackup = (now: number): Backup => ({ savedAt: now, data: { ...store().data, phaseTicks: [] } })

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
    ...(data.profile ? [['profile', data.profile] as Page] : []),
  ]
}

const pageKey = (kind: string, id: string) => store().keyFor(kind, id)

/** Adds a backup to what is here. Nothing is deleted, but the backup wins where both have the same item. */
export const restoreBackup = async (backup: Backup) => (await store().add(toPages(backup), { wins: true })).saved
