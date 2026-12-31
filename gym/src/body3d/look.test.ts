import { describe, expect, it } from 'vitest'
import { heatColor } from '../lib/heat'
import { MUSCLES } from '../lib/muscles'
import type { PerMuscle } from '../types'
import { bodyLook } from './look'

const every = (value: number) => Object.fromEntries(MUSCLES.map((m) => [m, value])) as PerMuscle
const average = { heightCm: 175, fat: 0, growth: every(0), weeklySets: every(0) }

describe('bodyLook', () => {
  it('scales with height', () => {
    expect(bodyLook(average).scale).toBe(1)
    expect(bodyLook({ ...average, heightCm: 192.5 }).scale).toBeCloseTo(1.1)
  })

  it('moves toward the lean or the heavy body, never both', () => {
    expect(bodyLook(average)).toMatchObject({ lean: 0, heavy: 0 })
    expect(bodyLook({ ...average, fat: -0.6 })).toMatchObject({ lean: 1, heavy: 0 })
    expect(bodyLook({ ...average, fat: 0.8 })).toMatchObject({ lean: 0, heavy: 0.5 })
    expect(bodyLook({ ...average, fat: 1.6 })).toMatchObject({ lean: 0, heavy: 1 })
  })

  it('makes a trained muscle bigger and more defined', () => {
    const { muscles } = bodyLook({ ...average, growth: { ...every(0), chest: 0.8 } })
    expect(muscles.chest.size).toBe(0.8)
    expect(muscles.chest.definition).toBeGreaterThan(muscles.back.definition)
  })

  it('hides definition under body fat', () => {
    const growth = every(0.5)
    const fit = bodyLook({ ...average, growth }).muscles.abs.definition
    const heavy = bodyLook({ ...average, growth, fat: 1.6 }).muscles.abs.definition
    expect(heavy).toBeLessThan(fit / 2)
  })

  it('colors only muscles trained this week, and only with the heatmap on', () => {
    const weeklySets = { ...every(0), quads: 10 }
    const on = bodyLook({ ...average, weeklySets }).muscles
    expect(on.quads).toMatchObject({ color: heatColor(10), strength: 1 })
    expect(on.chest.strength).toBe(0)
    expect(bodyLook({ ...average, weeklySets, heatmap: false }).muscles.quads.strength).toBe(0)
  })

  it('lights up the highlighted muscle even when it is untrained', () => {
    const { muscles } = bodyLook({ ...average, highlight: 'calves' })
    expect(muscles.calves.strength).toBeGreaterThan(0)
    expect(muscles.calves.glow).toBeGreaterThan(muscles.quads.glow)
  })
})
