import { describe, expect, it } from 'vitest'
import { countSets, oneRepMax, personalBests, volumeKg } from './strength'
import { workout } from './testing'

describe('oneRepMax', () => {
  it('uses the Epley formula', () => {
    expect(oneRepMax({ kg: 100, reps: 6 })).toBeCloseTo(120)
    expect(oneRepMax({ kg: 60, reps: 0 })).toBe(60)
  })
})

describe('personalBests', () => {
  it('keeps the highest estimate per exercise, strongest first', () => {
    const bests = personalBests([
      workout(1, { 'Bench press': [[60, 8], [70, 1]], Squat: [[80, 6]] }),
      workout(2, { 'Bench press': [[62.5, 8]] }),
    ])
    expect(bests.map((b) => b.name)).toEqual(['Squat', 'Bench press'])
    expect(bests[1]!.set).toEqual({ kg: 62.5, reps: 8 })
  })

  it('skips bodyweight and zero-rep sets', () => {
    expect(personalBests([workout(1, { 'Pull-up': [[0, 10]], Squat: [[80, 0]] })])).toEqual([])
  })
})

it('counts sets and volume', () => {
  const w = workout(1, { 'Bench press': [[60, 8], [60, 7]], Plank: [[0, 60]] })
  expect(countSets(w)).toBe(3)
  expect(volumeKg(w)).toBe(900)
})
