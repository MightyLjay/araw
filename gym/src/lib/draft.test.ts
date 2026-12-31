import { describe, expect, it } from 'vitest'
import { BUILT_IN_ROUTINES } from '../data/routines'
import type { Draft, DraftSet } from '../types'
import { addExercise, addSet, draftFromRoutine, draftToRoutine, emptyDraft, finishDraft, parseNumber } from './draft'

const set = (kg: string, reps: string, done: boolean): DraftSet => ({ kg, reps, done, targetReps: 10 })
const draft = (sets: DraftSet[], name = 'Push'): Draft => ({
  name,
  start: 1000,
  exercises: [{ name: 'Bench press', sets }],
})

describe('starting a workout', () => {
  it('makes empty sets from a routine', () => {
    const d = draftFromRoutine(BUILT_IN_ROUTINES[0]!, 5)
    expect(d).toMatchObject({ name: 'Push', start: 5 })
    expect(d.exercises[0]!.sets).toHaveLength(4)
    expect(d.exercises[0]!.sets[0]).toEqual({ kg: '', reps: '', done: false, targetReps: 8 })
  })

  it('adds an exercise with 3 to 5 sets, based on last time', () => {
    const count = (n: number) =>
      addExercise(emptyDraft(0), 'Squat', Array(n).fill({ kg: 80, reps: 6 })).exercises[0]!.sets
    expect(count(0)).toHaveLength(3)
    expect(count(4)).toHaveLength(4)
    expect(count(9)).toHaveLength(5)
    expect(count(4)[0]!.targetReps).toBe(6)
  })

  it('copies the last set when adding one, unticked', () => {
    expect(addSet([set('60', '8', true)])).toEqual([set('60', '8', true), set('60', '8', false)])
  })
})

describe('parseNumber', () => {
  it('reads points and commas as decimals, and junk as 0', () => {
    expect(parseNumber('62.5')).toBe(62.5)
    expect(parseNumber(' 62,5 ')).toBe(62.5)
    expect(parseNumber('abc')).toBe(0)
    expect(parseNumber('-20')).toBe(0)
    expect(parseNumber('1e999')).toBe(0)
  })
})

describe('finishDraft', () => {
  it('saves only ticked sets with reps', () => {
    const w = finishDraft(draft([set('60', '8', true), set('60', '8', false), set('60', '0', true)]), 'id', 9000)
    expect(w).toEqual({
      id: 'id',
      name: 'Push',
      start: 1000,
      end: 9000,
      exercises: [{ name: 'Bench press', sets: [{ kg: 60, reps: 8 }] }],
    })
  })

  it('returns null when nothing is ticked', () => {
    expect(finishDraft(draft([set('60', '8', false)]), 'id', 9000)).toBeNull()
  })

  it('names an unnamed workout', () => {
    expect(finishDraft(draft([set('60', '8', true)], '  '), 'id', 9000)!.name).toBe('Workout')
  })
})

it('turns a draft into a routine, using typed reps or the target', () => {
  expect(draftToRoutine(draft([set('60', '6', true), set('', '', false)]), 'r', ' Heavy ')).toEqual({
    id: 'r',
    name: 'Heavy',
    exercises: [{ name: 'Bench press', sets: 2, reps: 6 }],
  })
  expect(draftToRoutine(draft([set('', '', false)]), 'r', '').exercises[0]!.reps).toBe(10)
})
