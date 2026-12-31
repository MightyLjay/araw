import type { BodyLog, Exercise, Measurement, Profile, Routine, Workout } from '../types'
import { MUSCLES } from './muscles'

const APP = 'gym-body-tracker'
/** Raise this when the file's shape changes, and keep reading the older ones. */
const VERSION = 2

export type BackupData = {
  /** Null when no height or settings were saved yet. */
  profile: Profile | null
  bodyLogs: BodyLog[]
  measurements: Measurement[]
  workouts: Workout[]
  routines: Routine[]
  exercises: Exercise[]
  /** Ticks on the roadmap of the gym app on its own. Araw has no such page, so they are read and left out. */
  phaseTicks: { id: string; done: boolean }[]
}

export type Backup = { savedAt: number; data: BackupData }

export const backupToText = ({ savedAt, data }: Backup) =>
  JSON.stringify({ app: APP, version: VERSION, savedAt, data })

/** Reads a backup file. A file that is damaged or from elsewhere gives a message to show instead. */
export function parseBackup(text: string): Backup | { problem: string } {
  try {
    const file = object(JSON.parse(text))
    if (file.app !== APP) throw new Error('another app')
    if (number(file.version) > VERSION) {
      return { problem: 'This backup is from a newer version of the app. Update the app first.' }
    }
    const data = object(file.data)
    return {
      savedAt: time(file.savedAt),
      data: {
        profile: data.profile === null ? null : profile(data.profile),
        bodyLogs: list(data.bodyLogs, bodyLog),
        // Added in version 2.
        measurements: file.version === 1 ? [] : list(data.measurements, measurement),
        workouts: list(data.workouts, workout),
        routines: list(data.routines, routine),
        exercises: list(data.exercises, exercise),
        phaseTicks: list(data.phaseTicks, phaseTick),
      },
    }
  } catch {
    return { problem: 'That file isn’t a backup from this app, or it is damaged.' }
  }
}

// Each reader below returns a value it has checked, or throws.

function fail(expected: string): never {
  throw new Error(`Expected ${expected}`)
}

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) fail('an object')
  return value as Record<string, unknown>
}

const list = <T>(value: unknown, read: (item: Record<string, unknown>) => T): T[] =>
  Array.isArray(value) ? value.map((item) => read(object(item))) : fail('a list')

const text = (value: unknown): string =>
  typeof value === 'string' && value !== '' ? value : fail('text')

const number = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fail('a number')

/** A moment that a date can hold. */
const time = (value: unknown): number => (number(value) <= 8.64e15 ? number(value) : fail('a time'))

const oneOf = <T extends string>(value: unknown, options: readonly T[]): T =>
  options.find((option) => option === value) ?? fail(options.join(' or '))

const muscles = (value: unknown) =>
  Array.isArray(value) ? value.map((muscle) => oneOf(muscle, MUSCLES)) : fail('muscles')

const day = (value: unknown): string =>
  /^\d{4}-\d{2}-\d{2}$/.test(text(value)) ? text(value) : fail('a day')

function profile(value: unknown): Profile {
  const row = object(value)
  return {
    heightCm: number(row.heightCm),
    restSeconds: number(row.restSeconds),
    bodyType: oneOf(row.bodyType, ['male', 'female']),
    skinTone: oneOf(row.skinTone, ['light', 'medium', 'dark']),
  }
}

const bodyLog = (row: Record<string, unknown>): BodyLog => ({
  date: day(row.date),
  weightKg: number(row.weightKg),
})

function measurement(row: Record<string, unknown>): Measurement {
  const { waistCm, bodyFatPct } = row
  if (waistCm === undefined && bodyFatPct === undefined) fail('a waist or body fat')
  return {
    date: day(row.date),
    ...(waistCm !== undefined && { waistCm: number(waistCm) }),
    ...(bodyFatPct !== undefined && { bodyFatPct: number(bodyFatPct) }),
  }
}

const workout = (row: Record<string, unknown>): Workout => ({
  id: text(row.id),
  name: text(row.name),
  start: time(row.start),
  end: time(row.end),
  exercises: list(row.exercises, (e) => ({
    name: text(e.name),
    sets: list(e.sets, (s) => ({ kg: number(s.kg), reps: number(s.reps) })),
  })),
})

const routine = (row: Record<string, unknown>): Routine => ({
  id: text(row.id),
  name: text(row.name),
  exercises: list(row.exercises, (e) => ({
    name: text(e.name),
    sets: number(e.sets),
    reps: number(e.reps),
  })),
})

const exercise = (row: Record<string, unknown>): Exercise => ({
  name: text(row.name),
  primary: muscles(row.primary),
  secondary: muscles(row.secondary),
})

const phaseTick = (row: Record<string, unknown>) => ({ id: text(row.id), done: row.done === true })
