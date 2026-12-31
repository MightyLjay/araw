import { describe, expect, it } from 'vitest'
import { EXERCISES } from '../data/exercises'
import { BUILT_IN_ROUTINES } from '../data/routines'
import { DAY_MS } from './dates'
import { exerciseLookup, growth, muscleLabel, MUSCLES, weeklySets } from './muscles'
import { workout } from './testing'

const now = new Date(2026, 5, 15, 12).getTime()
const lookup = exerciseLookup([{ name: 'Sled push', primary: ['quads'], secondary: [] }])
const threeSets: [number, number][] = [[60, 8], [60, 8], [60, 7]]

describe('weeklySets', () => {
  it('counts a primary muscle as 1 per set and a secondary as half', () => {
    const sets = weeklySets([workout(now - DAY_MS, { 'Bench press': threeSets })], lookup, now)
    expect(sets.chest).toBe(3)
    expect(sets.triceps).toBe(1.5)
    expect(sets.shoulders).toBe(1.5)
    expect(sets.quads).toBe(0)
  })

  it('only counts the last 7 days', () => {
    const inside = workout(now - 7 * DAY_MS + 1000, { Squat: threeSets })
    const outside = workout(now - 7 * DAY_MS, { Squat: threeSets })
    expect(weeklySets([inside], lookup, now).quads).toBe(3)
    expect(weeklySets([outside], lookup, now).quads).toBe(0)
  })

  it('counts custom exercises and ignores unknown ones', () => {
    const w = workout(now, { 'Sled push': threeSets, 'Deleted exercise': threeSets })
    const sets = weeklySets([w], lookup, now)
    expect(sets.quads).toBe(3)
    expect(MUSCLES.reduce((sum, m) => sum + sets[m], 0)).toBe(3)
  })
})

describe('growth', () => {
  it('is 0 with no training', () => {
    expect(growth([], lookup, now).chest).toBe(0)
  })

  it('follows 1 - e^(-score/120)', () => {
    const result = growth([workout(now, { 'Bench press': threeSets })], lookup, now)
    expect(result.chest).toBeCloseTo(1 - Math.exp(-3 / 120), 10)
    expect(result.triceps).toBeCloseTo(1 - Math.exp(-1.5 / 120), 10)
  })

  it('fades old training by e^(-days/90)', () => {
    const result = growth([workout(now - 90 * DAY_MS, { 'Bench press': threeSets })], lookup, now)
    expect(result.chest).toBeCloseTo(1 - Math.exp((-3 * Math.exp(-1)) / 120), 10)
  })

  it('never goes past 1', () => {
    const lots = Array.from({ length: 2000 }, () => workout(now, { Squat: threeSets }))
    expect(growth(lots, lookup, now).quads).toBeLessThanOrEqual(1)
  })
})

describe('muscleLabel', () => {
  it('lists main muscles, then helpers', () => {
    expect(muscleLabel(lookup('Bench press'))).toBe('Chest · also triceps, shoulders')
    expect(muscleLabel(lookup('Plank'))).toBe('Abs')
  })
})

describe('exercise data', () => {
  it('has every exercise the built-in routines use', () => {
    const names = new Set(EXERCISES.map((e) => e.name))
    const used = BUILT_IN_ROUTINES.flatMap((r) => r.exercises.map((e) => e.name))
    expect(used.filter((name) => !names.has(name))).toEqual([])
  })

  it('has no duplicate names', () => {
    expect(new Set(EXERCISES.map((e) => e.name)).size).toBe(EXERCISES.length)
  })
})
