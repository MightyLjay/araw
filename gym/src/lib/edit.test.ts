import { describe, expect, it } from 'vitest'
import type { Workout } from '../types'
import { dayKey } from './dates'
import { applyEdit, startEdit, wrongField, type WorkoutEdit } from './edit'
import { workout } from './testing'

const at = (day: number, hour: number, minute = 0) => new Date(2026, 2, day, hour, minute).getTime()
const now = at(20, 12)
const push = workout(at(18, 18, 30), { 'Bench press': [[62.5, 8], [60, 8]], 'Lateral raise': [[10, 12]] })

/** Applies changes to the form of `push`. */
const save = (changes: Partial<WorkoutEdit>, original: Workout = push) =>
  applyEdit(original, { ...startEdit(original), ...changes }, now)
const bench = (...sets: [kg: string, reps: string][]) => ({
  exercises: [{ name: 'Bench press', sets: sets.map(([kg, reps]) => ({ kg, reps })) }],
})

describe('editing a saved workout', () => {
  it('changes nothing when nothing was edited, not even the seconds', () => {
    const odd = { ...push, end: push.start + 47 * 60_000 + 12_345 }
    expect(save({}, odd)).toEqual(odd)
  })

  it('saves new numbers, with a comma or a point', () => {
    expect(save(bench(['65', '6'], ['62,5', '8']))).toMatchObject({
      id: push.id,
      exercises: [{ name: 'Bench press', sets: [{ kg: 65, reps: 6 }, { kg: 62.5, reps: 8 }] }],
    })
  })

  it('counts a blank kg as no added weight and leaves out blank sets and exercises', () => {
    const { exercises } = bench(['', '12'], ['', ' '])
    expect(save({ exercises: [...exercises, { name: 'Squat', sets: [{ kg: '', reps: '' }] }] })).toMatchObject({
      exercises: [{ name: 'Bench press', sets: [{ kg: 0, reps: 12 }] }],
    })
  })

  it('says which set to fix instead of dropping it', () => {
    expect(save(bench(['60', '8'], ['60', '']))).toEqual({ problem: 'Bench press, set 2: enter the reps' })
    expect(save(bench(['60', '0']))).toEqual({ problem: 'Bench press, set 1: enter the reps' })
    expect(save(bench(['6o', '8']))).toEqual({ problem: 'Bench press, set 1: kg must be a number' })
    expect(wrongField({ kg: '60', reps: '8.5' })).toBe('reps')
    expect(wrongField({ kg: '-5', reps: '8' })).toBe('kg')
    expect(wrongField({ kg: '60', reps: '9'.repeat(400) })).toBe('reps')
  })

  it('does not save a workout without sets', () => {
    expect(save({ exercises: [] })).toHaveProperty('problem')
  })

  it('moves to another day at the same time, and keeps its length', () => {
    const moved = save({ day: '2026-03-15' }) as Workout
    expect(moved.start).toBe(at(15, 18, 30))
    expect(moved.end - moved.start).toBe(push.end - push.start)
  })

  it('never starts later than now', () => {
    expect(save({ day: dayKey(now) })).toMatchObject({ start: now })
  })

  it('refuses a missing, future or half-typed date', () => {
    for (const day of ['', '2026-03-21', '0002-03-15']) expect(save({ day })).toHaveProperty('problem')
  })

  it('changes the length', () => {
    expect(save({ minutes: '45' })).toMatchObject({ start: push.start, end: push.start + 45 * 60_000 })
    for (const minutes of ['', '0', '4.5', '1441']) expect(save({ minutes })).toHaveProperty('problem')
  })

  it('names an unnamed workout', () => {
    expect(save({ name: '  ' })).toMatchObject({ name: 'Workout' })
  })
})
