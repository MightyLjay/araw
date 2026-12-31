import { describe, expect, it } from 'vitest'
import { EXERCISES } from '../data/exercises'
import type { Muscle } from '../types'
import { DAY_MS } from './dates'
import { exerciseLookup, MUSCLES } from './muscles'
import { suggestExercises, weeklyRecap } from './recap'
import { workout } from './testing'

const now = new Date(2026, 5, 15, 12).getTime()
const daysAgo = (days: number) => now - days * DAY_MS
const lookup = exerciseLookup([])
const sets = (count: number) => Array.from({ length: count }, (): [number, number] => [50, 8])

describe('weeklyRecap', () => {
  const recap = (...workouts: Parameters<typeof weeklyRecap>[0]) => weeklyRecap(workouts, lookup, now)
  const names = (weeks: { muscle: Muscle }[]) => weeks.map((week) => week.muscle)

  it('splits the muscles at 5 sets', () => {
    const { underTrained, covered } = recap(workout(daysAgo(1), { 'Leg extension': sets(5), 'Leg curl': sets(4) }))
    expect(names(covered)).toEqual(['quads'])
    expect(names(underTrained)).toContain('hamstrings')
    expect(underTrained.length + covered.length).toBe(MUSCLES.length)
  })

  it('puts the longest wait first, before muscles with a few sets', () => {
    const { underTrained } = recap(
      workout(daysAgo(1), { 'Leg curl': sets(2) }),
      workout(daysAgo(9), { 'Calf raise': sets(4) }),
      workout(daysAgo(20), { Plank: sets(4) }),
    )
    const order = names(underTrained)
    // Never trained, then 20 days, then 9 days, then 2 sets this week.
    expect(order.slice(-3)).toEqual(['abs', 'calves', 'hamstrings'])
    expect(underTrained[0]?.lastTrained).toBeNull()
    expect(underTrained.find((week) => week.muscle === 'abs')).toEqual({
      muscle: 'abs',
      sets: 0,
      lastTrained: daysAgo(20),
    })
  })

  it('uses the newest workout for the last time, in any order', () => {
    const { underTrained } = recap(
      workout(daysAgo(8), { 'Calf raise': sets(3) }),
      workout(daysAgo(30), { 'Calf raise': sets(3) }),
    )
    expect(underTrained.find((week) => week.muscle === 'calves')?.lastTrained).toBe(daysAgo(8))
  })

  it('sorts covered muscles by sets', () => {
    const { covered } = recap(workout(daysAgo(1), { 'Calf raise': sets(6), 'Leg extension': sets(12) }))
    expect(names(covered)).toEqual(['quads', 'calves'])
  })
})

describe('suggestExercises', () => {
  const suggest = (muscles: Muscle[], ...workouts: Parameters<typeof weeklyRecap>[0]) =>
    Object.fromEntries(suggestExercises(muscles, EXERCISES, workouts))

  it('has a familiar exercise for every muscle on its own', () => {
    expect(MUSCLES.map((m) => suggest([m])[m])).toEqual([
      'Bench press',
      'Overhead press',
      'Pull-up',
      'Barbell curl',
      'Triceps pushdown',
      'Wrist curl',
      'Hanging leg raise',
      'Hip thrust',
      'Leg press',
      'Leg curl',
      'Calf raise',
    ])
  })

  it('lets muscles share an exercise', () => {
    expect(suggest(['quads', 'glutes'])).toEqual({ quads: 'Squat', glutes: 'Squat' })
  })

  it('prefers what the user did last for that muscle', () => {
    const older = workout(daysAgo(20), { 'Seated calf raise': sets(3) })
    const newer = workout(daysAgo(10), { 'Calf raise': sets(3) })
    expect(suggest(['calves'], newer, older)).toEqual({ calves: 'Calf raise' })
    expect(suggest(['calves'], older)).toEqual({ calves: 'Seated calf raise' })
  })

  it('stops at 6 exercises, keeping the muscles that need it most', () => {
    const single = {
      'Dumbbell fly': sets(3), 'Lateral raise': sets(3), Shrug: sets(3), 'Preacher curl': sets(3),
      'Skull crusher': sets(3), 'Wrist curl': sets(3), Plank: sets(3), 'Leg curl': sets(3),
    }
    const result = suggest(MUSCLES, workout(daysAgo(10), single))
    expect(new Set(Object.values(result)).size).toBe(6)
    expect(result.chest).toBe('Dumbbell fly')
    expect(result.calves).toBeUndefined()
  })

  it('ignores deleted exercises and has nothing to add when nothing is needed', () => {
    expect(suggest(['calves'], workout(daysAgo(10), { 'Old custom': sets(3) }))).toEqual({ calves: 'Calf raise' })
    expect(suggest([])).toEqual({})
  })
})
