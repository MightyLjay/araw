import { describe, expect, it } from 'vitest'
import { backupToText, parseBackup, type Backup } from './backup'
import { workout } from './testing'

const backup: Backup = {
  savedAt: 1_766_200_000_000,
  data: {
    profile: { heightCm: 180, restSeconds: 120, bodyType: 'female', skinTone: 'dark' },
    bodyLogs: [{ date: '2026-03-05', weightKg: 80.2 }],
    measurements: [
      { date: '2026-03-05', waistCm: 84.5, bodyFatPct: 18 },
      { date: '2026-03-12', waistCm: 84 },
    ],
    workouts: [workout(5, { 'Bench press': [[62.5, 8]], 'Pull-up': [[0, 10]] })],
    routines: [{ id: 'r1', name: 'Arms', exercises: [{ name: 'Barbell curl', sets: 3, reps: 10 }] }],
    exercises: [{ name: 'Sled push', primary: ['quads'], secondary: ['glutes'] }],
    phaseTicks: [{ id: 'p1f', done: true }],
  },
}

/** The backup as a file, with one part of its data swapped out. */
const fileWith = (changes: Record<string, unknown>) =>
  JSON.stringify({ ...JSON.parse(backupToText(backup)), data: { ...backup.data, ...changes } })

const problem = { problem: expect.any(String) }

describe('backup file', () => {
  it('gives back exactly what was saved', () => {
    expect(parseBackup(backupToText(backup))).toEqual(backup)
  })

  it('works before anything is logged', () => {
    const empty: Backup = {
      savedAt: 1,
      data: { profile: null, bodyLogs: [], measurements: [], workouts: [], routines: [], exercises: [], phaseTicks: [] },
    }
    expect(parseBackup(backupToText(empty))).toEqual(empty)
  })

  it.each([
    ['text that is not JSON', 'hello'],
    ['an empty file', ''],
    ['JSON that is not an object', 'null'],
    ['a file from another app', JSON.stringify({ app: 'other', version: 1, savedAt: 1, data: {} })],
    ['a file cut off halfway', backupToText(backup).slice(0, 200)],
    ['missing lists', fileWith({ workouts: undefined })],
    ['a weight that is not a number', fileWith({ bodyLogs: [{ date: '2026-03-05', weightKg: '80' }] })],
    ['a date in another format', fileWith({ bodyLogs: [{ date: '5 March', weightKg: 80 }] })],
    ['a waist that is not a number', fileWith({ measurements: [{ date: '2026-03-05', waistCm: '84' }] })],
    ['a measurement with nothing in it', fileWith({ measurements: [{ date: '2026-03-05' }] })],
    ['a muscle that does not exist', fileWith({ exercises: [{ name: 'X', primary: ['tail'], secondary: [] }] })],
    ['a workout with no id', fileWith({ workouts: [{ ...backup.data.workouts[0], id: undefined }] })],
  ])('refuses %s', (_, text) => {
    expect(parseBackup(text)).toEqual(problem)
  })

  it('asks for an update when the file is from a newer version', () => {
    const newer = JSON.stringify({ ...JSON.parse(backupToText(backup)), version: 3 })
    expect(parseBackup(newer)).toEqual({ problem: expect.stringContaining('newer version') })
  })

  it('reads files from before waist and body fat were added', () => {
    const { measurements: _, ...data } = backup.data
    const older = JSON.stringify({ ...JSON.parse(backupToText(backup)), version: 1, data })
    expect(parseBackup(older)).toEqual({ ...backup, data: { ...data, measurements: [] } })
  })

  it('leaves out fields it does not know', () => {
    const extra = fileWith({ bodyLogs: [{ date: '2026-03-05', weightKg: 80.2, surprise: 1 }] })
    expect(parseBackup(extra)).toEqual(backup)
  })
})
