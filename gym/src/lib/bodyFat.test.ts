import { describe, expect, it } from 'vitest'
import type { Measurement } from '../types'
import { bmi, bodyFatFactor } from './bmi'
import { bmiCorrection, bodyFatTrend, estimateBodyFat } from './bodyFat'

describe('estimateBodyFat', () => {
  it('follows the Relative Fat Mass formula', () => {
    expect(estimateBodyFat(80, 180, 'male')).toBe(19) // 64 − 20 × 180 / 80
    expect(estimateBodyFat(80, 180, 'female')).toBe(31) // 76 − 20 × 180 / 80
  })

  it('goes up with the waist', () => {
    expect(estimateBodyFat(95, 180, 'male')).toBeGreaterThan(estimateBodyFat(85, 180, 'male'))
  })

  it('stays between 3 and 60%', () => {
    expect(estimateBodyFat(40, 200, 'male')).toBe(3)
    expect(estimateBodyFat(200, 100, 'female')).toBe(60)
  })
})

describe('bodyFatTrend', () => {
  const trend = (measurements: Measurement[], heightCm = 180) => bodyFatTrend(measurements, heightCm, 'male')

  it('is empty before anything is measured', () => {
    expect(trend([])).toEqual({ points: [], isEstimate: false })
  })

  it('estimates from the waist when that is all there is', () => {
    expect(trend([{ date: '2026-03-01', waistCm: 90 }, { date: '2026-03-08', waistCm: 80 }])).toEqual({
      points: [{ date: '2026-03-01', value: 24 }, { date: '2026-03-08', value: 19 }],
      isEstimate: true,
    })
  })

  it('uses an entered body fat over the estimate from the same day', () => {
    expect(trend([{ date: '2026-03-01', waistCm: 90, bodyFatPct: 15 }])).toEqual({
      points: [{ date: '2026-03-01', value: 15 }],
      isEstimate: false,
    })
  })

  it('never mixes entered and estimated values', () => {
    const entered = { date: '2026-03-01', waistCm: 90, bodyFatPct: 15 }
    const waistOnly = { date: '2026-03-08', waistCm: 80 }
    expect(trend([entered, waistOnly])).toEqual({
      points: [{ date: '2026-03-01', value: 24 }, { date: '2026-03-08', value: 19 }],
      isEstimate: true,
    })
    expect(trend([entered, waistOnly, { date: '2026-03-09', bodyFatPct: 14 }])).toEqual({
      points: [{ date: '2026-03-01', value: 15 }, { date: '2026-03-09', value: 14 }],
      isEstimate: false,
    })
  })

  it('does not estimate without a height', () => {
    expect(trend([{ date: '2026-03-01', waistCm: 80 }], 0).points).toEqual([])
  })
})

describe('bmiCorrection', () => {
  const HEIGHT = 180
  const day = (n: number) => `2026-03-0${n}`
  /** The girth of the 3D body at a weight, once body fat was measured on day 2. */
  const girth = (kgNow: number, bodyFatPct: number, kgThen = 90) =>
    bodyFatFactor(
      bmi(kgNow, HEIGHT),
      bmiCorrection(
        { date: day(2), value: bodyFatPct },
        'male',
        [{ date: day(1), weightKg: kgThen }, { date: day(3), weightKg: kgNow }],
        HEIGHT,
      ),
    )

  it('makes a muscular body lean even at a high BMI', () => {
    expect(bodyFatFactor(bmi(90, HEIGHT))).toBeGreaterThan(0.8)
    expect(girth(90, 12)).toBeCloseTo(-0.6)
  })

  it('matches the measured body fat while the weight stays the same', () => {
    expect(girth(90, 18)).toBeCloseTo(0)
    expect(girth(90, 28)).toBeCloseTo(1)
  })

  it('still follows the weight after the measurement', () => {
    expect(girth(95, 18)).toBeGreaterThan(girth(90, 18))
    expect(girth(85, 18)).toBeLessThan(girth(90, 18))
  })

  it('uses the first weigh-in when the measurement is older, and nothing without weigh-ins', () => {
    const old = { date: '2026-01-01', value: 18 }
    expect(bmiCorrection(old, 'male', [{ date: day(1), weightKg: 90 }], HEIGHT)).toBeCloseTo(-0.825, 2)
    expect(bmiCorrection(old, 'male', [], HEIGHT)).toBe(0)
  })
})
