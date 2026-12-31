import { describe, expect, it } from 'vitest'
import type { DraftSet } from '../types'
import { previousSet, previousSets, suggestSet, toggleSet } from './previous'
import { workout } from './testing'

const set = (kg = '', reps = '', done = false): DraftSet => ({ kg, reps, done, targetReps: 8 })

describe('previousSets', () => {
  it('uses the most recent workout with the exercise, in any list order', () => {
    const workouts = [
      workout(200, { Squat: [[80, 6]] }),
      workout(300, { Deadlift: [[100, 5]] }),
      workout(100, { Squat: [[70, 6]] }),
    ]
    expect(previousSets(workouts, 'Squat')).toEqual([{ kg: 80, reps: 6 }])
    expect(previousSets(workouts, 'Plank')).toEqual([])
  })

  it('matches set numbers, and repeats the final set for extra ones', () => {
    const sets = [{ kg: 60, reps: 8 }, { kg: 65, reps: 6 }]
    expect(previousSet(sets, 0)).toEqual({ kg: 60, reps: 8 })
    expect(previousSet(sets, 4)).toEqual({ kg: 65, reps: 6 })
    expect(previousSet([], 0)).toBeUndefined()
  })
})

describe('suggestSet', () => {
  it('suggests last session first', () => {
    expect(suggestSet([{ kg: 60, reps: 8 }], [set('70', '5'), set()], 1)).toEqual({ kg: '60', reps: '8' })
  })

  it('falls back to the nearest filled set above, field by field', () => {
    expect(suggestSet([], [set('40', '12'), set('45'), set()], 2)).toEqual({ kg: '45', reps: '12' })
  })

  it('falls back to 0 kg and the target reps', () => {
    expect(suggestSet([], [set()], 0)).toEqual({ kg: '0', reps: '8' })
  })
})

describe('toggleSet', () => {
  it('fills only the empty fields when ticked', () => {
    const [first] = toggleSet([{ kg: 60, reps: 8 }], [set('62.5')], 0)
    expect(first).toMatchObject({ kg: '62.5', reps: '8', done: true })
  })

  it('keeps the numbers when unticked', () => {
    const [first] = toggleSet([], [set('50', '10', true)], 0)
    expect(first).toMatchObject({ kg: '50', reps: '10', done: false })
  })
})
